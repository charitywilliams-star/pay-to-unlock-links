create extension if not exists pgcrypto;

create type public.link_status as enum ('draft', 'live', 'paused', 'archived');
create type public.purchase_status as enum ('pending', 'confirmed', 'failed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  username text unique,
  wallet_address varchar(42) unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_wallet_checksum_format check (wallet_address is null or wallet_address ~ '^0x[0-9a-fA-F]{40}$')
);

create table public.content_links (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title varchar(100) not null check (char_length(title) between 3 and 100),
  description varchar(500) not null default '' check (char_length(description) <= 500),
  slug varchar(50) not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  price_minor bigint not null check (price_minor > 0 and price_minor <= 100000000000),
  currency varchar(20) not null default 'UNVERIFIED_TOKEN' check (currency in ('USDC', 'UNVERIFIED_TOKEN')),
  status public.link_status not null default 'draft',
  storage_path text not null,
  cover_path text,
  contract_listing_id varchar(66),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.content_links(id) on delete restrict,
  creator_id uuid not null references public.profiles(id) on delete restrict,
  buyer_wallet varchar(42) not null check (buyer_wallet ~ '^0x[0-9a-fA-F]{40}$'),
  amount_minor bigint not null check (amount_minor > 0),
  token_address varchar(42) not null,
  chain_id bigint not null check (chain_id in (31337, 80002)),
  tx_hash varchar(66) not null,
  log_index integer not null check (log_index >= 0),
  block_number bigint not null,
  status public.purchase_status not null default 'confirmed',
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint purchases_tx_log_unique unique (tx_hash, log_index)
);

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null unique references public.purchases(id) on delete cascade,
  link_id uuid not null references public.content_links(id) on delete restrict,
  buyer_wallet varchar(42) not null check (buyer_wallet ~ '^0x[0-9a-fA-F]{40}$'),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table public.checkout_events (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.content_links(id) on delete cascade,
  event_type text not null default 'view' check (event_type in ('view', 'attempt')),
  created_at timestamptz not null default now()
);

create index content_links_creator_id_idx on public.content_links(creator_id);
create index content_links_status_idx on public.content_links(status);
create index purchases_link_id_idx on public.purchases(link_id);
create index purchases_creator_id_idx on public.purchases(creator_id);
create index purchases_buyer_wallet_idx on public.purchases(buyer_wallet);
create index purchases_tx_hash_idx on public.purchases(tx_hash);
create index entitlements_buyer_wallet_idx on public.entitlements(buyer_wallet);
create index checkout_events_link_id_idx on public.checkout_events(link_id);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create or replace function public.record_verified_purchase(
  p_link_id uuid,
  p_creator_id uuid,
  p_buyer_wallet varchar,
  p_amount_minor bigint,
  p_token_address varchar,
  p_chain_id bigint,
  p_tx_hash varchar,
  p_log_index integer,
  p_block_number bigint
)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  v_purchase_id uuid;
begin
  insert into public.purchases (
    link_id, creator_id, buyer_wallet, amount_minor, token_address,
    chain_id, tx_hash, log_index, block_number, status, confirmed_at
  ) values (
    p_link_id, p_creator_id, p_buyer_wallet, p_amount_minor, p_token_address,
    p_chain_id, p_tx_hash, p_log_index, p_block_number, 'confirmed', now()
  ) on conflict (tx_hash, log_index) do nothing returning id into v_purchase_id;

  if v_purchase_id is null then
    select id into v_purchase_id from public.purchases
    where tx_hash = p_tx_hash and log_index = p_log_index;
    if not exists (
      select 1 from public.purchases
      where id = v_purchase_id and link_id = p_link_id
        and buyer_wallet = p_buyer_wallet and amount_minor = p_amount_minor
    ) then
      raise exception 'Transaction event already recorded with different details';
    end if;
    return v_purchase_id;
  end if;

  insert into public.entitlements (purchase_id, link_id, buyer_wallet)
  values (v_purchase_id, p_link_id, p_buyer_wallet);
  return v_purchase_id;
end;
$$;

revoke all on function public.record_verified_purchase(uuid, uuid, varchar, bigint, varchar, bigint, varchar, integer, bigint) from public, anon, authenticated;
grant execute on function public.record_verified_purchase(uuid, uuid, varchar, bigint, varchar, bigint, varchar, integer, bigint) to service_role;

create or replace function public.creator_analytics(p_creator_id uuid)
returns jsonb
language sql
stable
security definer set search_path = ''
as $$
  select jsonb_build_object(
    'revenue_minor', coalesce((
      select sum(amount_minor) from public.purchases
      where creator_id = p_creator_id and status = 'confirmed'
    ), 0)::text,
    'unlocks', (
      select count(*) from public.purchases
      where creator_id = p_creator_id and status = 'confirmed'
    ),
    'active_links', (
      select count(*) from public.content_links
      where creator_id = p_creator_id and status = 'live'
    ),
    'checkout_views', (
      select count(*) from public.checkout_events e
      join public.content_links l on l.id = e.link_id
      where l.creator_id = p_creator_id and e.event_type = 'view'
    ),
    'recent_revenue_minor', coalesce((
      select jsonb_agg(recent.amount_minor::text order by recent.confirmed_at)
      from (
        select amount_minor, confirmed_at from public.purchases
        where creator_id = p_creator_id and status = 'confirmed'
        order by confirmed_at desc limit 7
      ) recent
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.creator_analytics(uuid) from public, anon, authenticated;
grant execute on function public.creator_analytics(uuid) to service_role;

alter table public.profiles enable row level security;
alter table public.content_links enable row level security;
alter table public.purchases enable row level security;
alter table public.entitlements enable row level security;
alter table public.checkout_events enable row level security;

create policy "Users read own profile" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "Creators read own links" on public.content_links for select to authenticated using (auth.uid() = creator_id);
create policy "Buyers read own purchases" on public.purchases for select to authenticated using (lower(buyer_wallet) = lower((select wallet_address from public.profiles where id = auth.uid())));
create policy "Creators read sales" on public.purchases for select to authenticated using (auth.uid() = creator_id);
create policy "Buyers read own entitlements" on public.entitlements for select to authenticated using (lower(buyer_wallet) = lower((select wallet_address from public.profiles where id = auth.uid())));

insert into storage.buckets (id, name, public)
values ('protected-content', 'protected-content', false)
on conflict (id) do update set public = false;