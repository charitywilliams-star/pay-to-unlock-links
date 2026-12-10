alter table public.purchases
  drop constraint if exists purchases_chain_id_check;

alter table public.purchases
  add constraint purchases_chain_id_check check (chain_id in (31337, 80002));
