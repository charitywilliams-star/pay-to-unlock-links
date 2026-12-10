import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  Archive,
  BarChart3,
  Check,
  ChevronDown,
  CircleDollarSign,
  Copy,
  FileUp,
  HelpCircle,
  LayoutDashboard,
  Link2,
  LoaderCircle,
  LogIn,
  LogOut,
  Menu,
  MousePointerClick,
  Pause,
  Pencil,
  Plus,
  ShoppingBag,
  UnlockKeyhole,
  Wallet,
  X,
} from "lucide-react";
import { api, publicApi } from "./lib/api";
import {
  purchaseGateListing,
  registerGateListing,
  setGateListingActive,
  updateGateListingPrice,
} from "./lib/gatePayments";
import { supabase } from "./lib/supabase";
import { connectWallet, getInjectedProvider } from "./lib/wallet";

type LinkStatus = "draft" | "live" | "paused" | "archived";
type ContentLink = {
  id: string;
  title: string;
  description: string;
  slug: string;
  price_minor: string;
  contract_listing_id?: string | null;
  status: LinkStatus;
  created_at: string;
};
type Purchase = {
  id: string;
  link_title: string;
  amount_minor: string;
  buyer_wallet: string;
  tx_hash: string;
  confirmed_at: string;
  status: string;
};
type Analytics = {
  revenue_minor: string;
  unlocks: number;
  active_links: number;
  checkout_views: number;
  conversion_rate: number | null;
  recent_revenue_minor: string[];
};
type Listing = Pick<
  ContentLink,
  "title" | "description" | "slug" | "price_minor"
> & {
  creator_name: string;
  id: string;
  contract_listing_id: string | null;
};
type ChainReadiness = {
  chainId: number;
  confirmationsRequired: number;
  network: string;
  mode: string;
  contractAddress: string | null;
  contractCodeBytes: number;
  contractTokenAddress: string | null;
  configuredTokenAddress: string | null;
  tokenCodeBytes: number;
  tokenName: string | null;
  tokenSymbol: string | null;
  tokenDecimals: number | null;
  abiAvailable: boolean;
  requiredContractFunctionsAvailable: boolean;
  purchaseEventAvailable: boolean;
  paymentReady: boolean;
  blockers: string[];
};
type View = "overview" | "links" | "purchases" | "analytics" | "profile";

const emptyAnalytics: Analytics = {
  revenue_minor: "0",
  unlocks: 0,
  active_links: 0,
  checkout_views: 0,
  conversion_rate: null,
  recent_revenue_minor: [],
};
function money(minor?: string | null) {
  if (minor == null) return "—";
  const amount = BigInt(minor);
  const whole = (amount / 1_000_000n).toString();
  const fraction = (amount % 1_000_000n).toString().padStart(6, "0");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${grouped}${fraction ? `.${fraction.replace(/0+$/, "")}` : ".00"} token units`;
}

function minorToPrice(minor: string) {
  const amount = BigInt(minor);
  const whole = (amount / 1_000_000n).toString();
  const fraction = (amount % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

function parsePriceMinor(value: string) {
  if (!/^\d{1,6}(?:\.\d{1,6})?$/.test(value)) {
    throw new Error("Enter a positive amount with up to 6 decimal places.");
  }
  const [whole, fraction = ""] = value.split(".");
  const amount = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, "0"));
  if (amount <= 0n || amount > 100_000_000_000n) {
    throw new Error("Price must be greater than zero and at most 100,000 USDC.");
  }
  return amount.toString();
}

function chartHeight(value: string, values: string[]) {
  const maximum = values.reduce((largest, current) => {
    const amount = BigInt(current);
    return amount > largest ? amount : largest;
  }, 1n);
  const scaled = Number((BigInt(value) * 9000n) / maximum) / 100;
  return Math.max(8, scaled);
}

function shorten(value?: string) {
  return value ? `${value.slice(0, 6)}…${value.slice(-4)}` : "";
}

function App() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<{
    display_name: string | null;
    wallet_address: string | null;
  } | null>(null);
  const [walletAddress, setWalletAddress] = useState("");
  const [view, setView] = useState<View>("overview");
  const [links, setLinks] = useState<ContentLink[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [buyerPurchases, setBuyerPurchases] = useState<Purchase[]>([]);
  const [purchaseMode, setPurchaseMode] = useState<"sales" | "buying">("sales");
  const [analytics, setAnalytics] = useState<Analytics>(emptyAnalytics);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<ContentLink | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | LinkStatus>("all");
  const [authMode, setAuthMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [profileName, setProfileName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [slug, setSlug] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [publicListing, setPublicListing] = useState<Listing | null>(null);
  const [checkoutState, setCheckoutState] = useState("");
  const [chainReadiness, setChainReadiness] = useState<ChainReadiness | null>(
    null,
  );

  const isPublicRoute =
    /^\/p\//.test(window.location.pathname) ||
    /^\/unlock\//.test(window.location.pathname);
  const publicSlug = window.location.pathname.match(/^\/p\/([^/]+)/)?.[1];
  const unlockLinkId =
    window.location.pathname.match(/^\/unlock\/([^/]+)/)?.[1];
  const filteredLinks = useMemo(
    () =>
      links.filter((item) => {
        const matchesText = `${item.title} ${item.slug}`
          .toLowerCase()
          .includes(search.toLowerCase().trim());
        return matchesText && (filter === "all" || item.status === filter);
      }),
    [links, search, filter],
  );

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    void supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) =>
      setSession(nextSession),
    );
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setProfile(null);
      setLinks([]);
      setPurchases([]);
      setBuyerPurchases([]);
      setAnalytics(emptyAnalytics);
      setLoading(false);
      return;
    }
    void loadDashboard();
  }, [session]);

  useEffect(() => {
    publicApi<ChainReadiness>("/chain/readiness")
      .then(setChainReadiness)
      .catch((cause) => setError(messageOf(cause)));
  }, []);

  useEffect(() => {
    if (!publicSlug) return;
    setLoading(true);
    publicApi<Listing>(`/public/links/${encodeURIComponent(publicSlug)}`)
      .then(setPublicListing)
      .catch((cause) => setError(messageOf(cause)))
      .finally(() => setLoading(false));
  }, [publicSlug]);

  useEffect(() => {
    const ethereum = getInjectedProvider();
    if (!ethereum) return;
    void ethereum
      .request({ method: "eth_accounts" })
      .then((accounts) => {
        if (Array.isArray(accounts) && accounts[0])
          setWalletAddress(accounts[0] as string);
      })
      .catch(() => undefined);
    const changed = (accounts: string[]) => setWalletAddress(accounts[0] ?? "");
    const chainChanged = () => setWalletAddress("");
    ethereum.on?.("accountsChanged", changed);
    ethereum.on?.("chainChanged", chainChanged);
    return () => {
      ethereum.removeListener?.("accountsChanged", changed);
      ethereum.removeListener?.("chainChanged", chainChanged);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const notify = (event: Event) =>
      setToast((event as CustomEvent<string>).detail);
    window.addEventListener("gate-toast", notify);
    return () => window.removeEventListener("gate-toast", notify);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const returnFocus = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    dialog?.querySelector<HTMLElement>("input:not([type='file'])")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setModalOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [href]",
        ),
      );
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      returnFocus?.focus();
    };
  }, [modalOpen]);

  async function loadDashboard() {
    setLoading(true);
    setError("");
    try {
      const [me, ownLinks, ownPurchases, ownBuyerPurchases, ownAnalytics] =
        await Promise.all([
          api<{
            profile: {
              display_name: string | null;
              wallet_address: string | null;
            };
          }>("/me"),
          api<ContentLink[]>("/links"),
          api<Purchase[]>("/creator/purchases"),
          api<Purchase[]>("/purchases"),
          api<Analytics>("/creator/analytics"),
        ]);
      setProfile(me.profile);
      setProfileName(me.profile.display_name || "");
      setLinks(ownLinks);
      setPurchases(ownPurchases);
      setBuyerPurchases(ownBuyerPurchases);
      setAnalytics(ownAnalytics);
      setWalletAddress(me.profile.wallet_address ?? "");
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setLoading(false);
    }
  }

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    if (!supabase)
      return setError(
        "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable authentication.",
      );
    setBusy(true);
    setError("");
    try {
      if (authMode === "sign-up") {
        const { error: authError } = await supabase.auth.signUp({
          email: authEmail,
          password: authPassword,
          options: { data: { display_name: authName } },
        });
        if (authError) throw authError;
        setToast("Check your email to confirm your account.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: authEmail,
          password: authPassword,
        });
        if (authError) throw authError;
      }
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setView("overview");
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{
        profile: { display_name: string; wallet_address: string | null };
      }>("/me", {
        method: "PATCH",
        body: JSON.stringify({ display_name: profileName.trim() }),
      });
      setProfile(result.profile);
      setToast("Profile updated.");
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function submitLink(event: FormEvent) {
    event.preventDefault();
    if (editingLink) {
      setBusy(true);
      setError("");
      try {
        const priceMinor = parsePriceMinor(price);
        const changedPrice = priceMinor !== editingLink.price_minor;
        let txHash: string | undefined;
        let transactionWallet: string | undefined;
        if (changedPrice && editingLink.contract_listing_id) {
          if (!chainReadiness?.paymentReady) {
            throw new Error(`GatePayments transactions are disabled: ${chainReadiness?.blockers.join(" ") || "readiness checks are still loading."}`);
          }
          transactionWallet = await connectWallet(chainReadiness.chainId);
          if (profile?.wallet_address?.toLowerCase() !== transactionWallet.toLowerCase()) {
            throw new Error("Connect the creator wallet associated with this profile.");
          }
          txHash = await updateGateListingPrice(
            chainReadiness,
            editingLink.contract_listing_id,
            priceMinor,
          );
        }
        await api(`/links/${editingLink.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            price,
            ...(txHash ? { txHash, walletAddress: transactionWallet } : {}),
          }),
        });
        setModalOpen(false);
        setEditingLink(null);
        setTitle("");
        setDescription("");
        setToast("Link details updated.");
        await loadDashboard();
      } catch (cause) {
        setError(messageOf(cause));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!file) return setError("Choose a protected file first.");
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.set("title", title.trim());
      body.set("description", description.trim());
      body.set("price", price);
      body.set("slug", slug.trim().toLowerCase());
      body.set("file", file);
      await api("/links", { method: "POST", body });
      setModalOpen(false);
      setEditingLink(null);
      setTitle("");
      setDescription("");
      setPrice("");
      setSlug("");
      setFile(null);
      setToast("Draft saved. Publish it when ready.");
      await loadDashboard();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function manageLink(
    item: ContentLink,
    action: "publish" | "pause" | "resume" | "archive",
  ) {
    setBusy(true);
    setError("");
    try {
      const endpointAction = action === "resume" ? "publish" : action;
      if (!chainReadiness?.paymentReady) {
        throw new Error(`GatePayments transactions are disabled: ${chainReadiness?.blockers.join(" ") || "readiness checks are still loading."}`);
      }
      const transactionWallet = await connectWallet(chainReadiness.chainId);
      if (profile?.wallet_address?.toLowerCase() !== transactionWallet.toLowerCase()) {
        throw new Error("Connect the creator wallet associated with this profile.");
      }
      let txHash: string;
      if (action === "publish" && !item.contract_listing_id) {
        const registration = await registerGateListing(
          chainReadiness,
          item.id,
          item.price_minor,
        );
        txHash = registration.txHash;
      } else {
        if (!item.contract_listing_id) {
          throw new Error("This link has not been registered on GatePayments.");
        }
        txHash = await setGateListingActive(
          chainReadiness,
          item.contract_listing_id,
          action === "publish" || action === "resume",
        );
      }
      await api(`/links/${item.id}/${endpointAction}`, {
        method: "POST",
        body: JSON.stringify({ txHash, walletAddress: transactionWallet }),
      });
      await loadDashboard();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function connectCreatorWallet() {
    setBusy(true);
    setError("");
    try {
      const address = await connectWallet(chainReadiness?.chainId);
      if (!session) {
        setWalletAddress(address);
        setToast(
          "Wallet connected. Sign in to associate it with your creator profile.",
        );
        return;
      }
      const challenge = await api<{ message: string }>("/me/wallet/challenge", {
        method: "POST",
        body: JSON.stringify({ address }),
      });
      const ethereum = getInjectedProvider();
      if (!ethereum) throw new Error("No injected wallet was found.");
      const { BrowserProvider } = await import("ethers");
      const signer = await new BrowserProvider(ethereum as any).getSigner();
      const signature = await signer.signMessage(challenge.message);
      await api("/me/wallet/verify", {
        method: "POST",
        body: JSON.stringify({ address, signature }),
      });
      setWalletAddress(address);
      setProfile((current) =>
        current ? { ...current, wallet_address: address } : current,
      );
      setToast("Wallet associated with your profile.");
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function buyListing() {
    if (!publicListing) return;
    setError("");
    if (!chainReadiness?.paymentReady) {
      const blockers = chainReadiness?.blockers ?? [
        "GatePayments contract and token checks are still loading.",
      ];
      setError(`Payment is disabled: ${blockers.join(" ")}`);
      return;
    }
    if (!publicListing.contract_listing_id) {
      setError("This listing has not been registered with GatePayments.");
      return;
    }
    setBusy(true);
    setCheckoutState("Connect your wallet to continue.");
    try {
      const buyerWallet = await connectWallet(chainReadiness.chainId);
      const result = await purchaseGateListing(
        chainReadiness,
        publicListing.contract_listing_id,
        publicListing.price_minor,
        () => setCheckoutState("Approve the exact listing amount in your wallet."),
      );
      setCheckoutState("Purchase confirmed. Verifying the on-chain receipt…");
      await publicApi("/purchases/verify", {
        method: "POST",
        body: JSON.stringify({
          txHash: result.txHash,
          linkId: publicListing.id,
          buyerWallet,
        }),
      });
      setCheckoutState("Purchase verified. Opening your content access page…");
      window.location.assign(`/unlock/${publicListing.id}`);
    } catch (cause) {
      setError(messageOf(cause));
      setCheckoutState("No verified purchase was recorded.");
    } finally {
      setBusy(false);
    }
  }

  async function requestUnlock() {
    if (!unlockLinkId) return;
    setBusy(true);
    setError("");
    try {
      const address = await connectWallet(chainReadiness?.chainId);
      const challenge = await publicApi<{ message: string }>(
        `/content/${unlockLinkId}/challenge`,
        { method: "POST", body: JSON.stringify({ walletAddress: address }) },
      );
      const ethereum = getInjectedProvider();
      if (!ethereum) throw new Error("No injected wallet was found.");
      const { BrowserProvider } = await import("ethers");
      const signer = await new BrowserProvider(ethereum as any).getSigner();
      const signature = await signer.signMessage(challenge.message);
      const result = await publicApi<{ url: string }>(
        `/content/${unlockLinkId}/access`,
        {
          method: "POST",
          body: JSON.stringify({ walletAddress: address, signature }),
        },
      );
      window.location.assign(result.url);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  function openCreateLink() {
    setEditingLink(null);
    setTitle("");
    setDescription("");
    setPrice("");
    setSlug("");
    setFile(null);
    setError("");
    setModalOpen(true);
  }

  function openEditLink(item: ContentLink) {
    setEditingLink(item);
    setTitle(item.title);
    setDescription(item.description);
    setPrice(minorToPrice(item.price_minor));
    setError("");
    setModalOpen(true);
  }

  if (isPublicRoute) {
    if (loading)
      return (
        <main className="public-page">
          <p>Loading Gate listing…</p>
        </main>
      );
    if (unlockLinkId)
      return (
        <main className="public-page">
          <section className="public-panel">
            <Brand />
            <p className="eyebrow">Verified purchase access</p>
            <h1>Your content is protected</h1>
            <p>
              Prove ownership of the wallet used for this purchase to receive a
              short-lived access link.
            </p>
            {error && <ErrorBanner message={error} />}
            <button
              className="primary-button"
              disabled={busy}
              onClick={requestUnlock}
            >
              <Wallet size={16} />
              {busy ? "Verifying wallet…" : "Verify wallet and unlock"}
            </button>
          </section>
        </main>
      );
    return (
      <main className="public-page">
        <section className="public-panel">
          <Brand />
          {publicListing ? (
            <>
              <p className="eyebrow">
                Paid content · {chainReadiness?.network || "Configured network"}
              </p>
              <h1>{publicListing.title}</h1>
              <p>{publicListing.description || "Protected creator content."}</p>
              <p className="creator-byline">By {publicListing.creator_name}</p>
              <strong className="public-price">
                {money(publicListing.price_minor)}
              </strong>
              <p className="testnet-note">
                {chainReadiness?.network || "Configured network"}. Payment
                requires a verified GatePayments deployment and payment token.
              </p>
              {chainReadiness && (
                <div className="readiness-panel" role="status">
                  <strong>{chainReadiness.network} GatePayments readiness</strong>
                  <span>
                    GatePayments: {chainReadiness.contractAddress || "not configured"} (
                    {chainReadiness.contractCodeBytes} bytes)
                  </span>
                  <span>
                    Token:{" "}
                    {chainReadiness.contractTokenAddress ||
                      chainReadiness.configuredTokenAddress ||
                      "not configured"}
                  </span>
                  <span>
                    Metadata: {chainReadiness.tokenName || "unavailable"} /{" "}
                    {chainReadiness.tokenSymbol || "unavailable"} /{" "}
                    {chainReadiness.tokenDecimals ?? "unavailable"} decimals
                  </span>
                  {chainReadiness.blockers.map((blocker) => (
                    <span className="readiness-blocker" key={blocker}>
                      {blocker}
                    </span>
                  ))}
                </div>
              )}
              {checkoutState && <p role="status">{checkoutState}</p>}
              {error && <ErrorBanner message={error} />}
              <button
                className="primary-button"
                disabled={busy || !chainReadiness?.paymentReady}
                onClick={buyListing}
              >
                <Wallet size={16} />
                {busy
                  ? "Checking readiness…"
                  : chainReadiness?.paymentReady
                    ? "Connect wallet and pay"
                    : "Payment unavailable"}
              </button>
            </>
          ) : (
            <>
              <h1>Link unavailable</h1>
              <p>
                {error || "This listing is not live or could not be found."}
              </p>
            </>
          )}
        </section>
      </main>
    );
  }

  const displayName =
    profile?.display_name ||
    session?.user?.user_metadata?.display_name ||
    session?.user?.email?.split("@")[0] ||
    "Creator";
  const visiblePurchases =
    purchaseMode === "sales" ? purchases : buyerPurchases;
  const nav = [
    { key: "overview" as const, label: "Overview", icon: LayoutDashboard },
    { key: "links" as const, label: "Links", icon: Link2 },
    { key: "purchases" as const, label: "Purchases", icon: ShoppingBag },
    { key: "analytics" as const, label: "Analytics", icon: BarChart3 },
  ];

  return (
    <>
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <Brand />
        <nav className="nav" aria-label="Primary navigation">
          {nav.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              className={`nav-item ${view === key ? "active" : ""}`}
              onClick={() => {
                setView(key);
                setMobileOpen(false);
              }}
            >
              <Icon />
              <span>{label}</span>
              {key === "links" && (
                <span className="nav-count">{links.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => setView("profile")}>
            <HelpCircle />
            <span>Profile & wallet</span>
          </button>
          <div className="profile">
            <div className="avatar">
              {displayName.slice(0, 2).toUpperCase()}
            </div>
            <div className="profile-copy">
              <strong>{displayName}</strong>
              <span>{session?.user?.email || "Read-only preview"}</span>
            </div>
            {session && (
              <button
                className="icon-button"
                aria-label="Sign out"
                onClick={signOut}
              >
                <LogOut size={17} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button
            className="mobile-menu icon-button"
            aria-label="Open menu"
            onClick={() => setMobileOpen((open) => !open)}
          >
            <Menu />
          </button>
          <div>
            <p className="eyebrow">Creator dashboard</p>
            <h1>
              {view === "overview"
                ? `Good day, ${displayName}`
                : nav.find((item) => item.key === view)?.label ||
                  "Profile & wallet"}
            </h1>
          </div>
          <div className="top-actions">
            <button
              className="wallet-button"
              onClick={connectCreatorWallet}
              disabled={busy}
            >
              <span
                className="status-dot"
                style={{ background: walletAddress ? "#3fa873" : "#c5c9c4" }}
              />
              <span>
                {walletAddress ? shorten(walletAddress) : "Connect wallet"}
              </span>
              <ChevronDown size={14} />
            </button>
            {session && (
              <button
                className="primary-button"
                onClick={() => {
                  setError("");
                  setModalOpen(true);
                }}
              >
                <Plus size={17} />
                <span>Create link</span>
              </button>
            )}
            {!session && supabase && (
              <button
                className="primary-button"
                onClick={() =>
                  document
                    .getElementById("auth-panel")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                <LogIn size={16} />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </header>
        {!supabase && (
          <div className="notice" role="status">
            Preview only. Configure Supabase and the backend to enable accounts,
            stored links, and verified activity.
          </div>
        )}
        {error && <ErrorBanner message={error} onClose={() => setError("")} />}
        {loading && (
          <div className="loading-state">
            <LoaderCircle className="spin" /> Loading verified dashboard data…
          </div>
        )}
        {!loading && view === "overview" && (
          <>
            <section
              className="stats-grid"
              aria-label="Verified summary statistics"
            >
              <Stat
                label="Confirmed revenue"
                value={session ? money(analytics.revenue_minor) : "—"}
                icon={<CircleDollarSign />}
              />
              <Stat
                label="Verified unlocks"
                value={session ? String(analytics.unlocks) : "—"}
                icon={<UnlockKeyhole />}
              />
              <Stat
                label="Checkout conversion"
                value={
                  session && analytics.conversion_rate != null
                    ? `${analytics.conversion_rate.toFixed(1)}%`
                    : "—"
                }
                icon={<MousePointerClick />}
              />
              <Stat
                label="Live links"
                value={session ? String(analytics.active_links) : "—"}
                icon={<Link2 />}
              />
            </section>
            <section className="insights-grid">
              <article className="chart-card">
                <div className="card-heading">
                  <div>
                    <p className="eyebrow">Verified network records</p>
                    <h2>Revenue</h2>
                  </div>
                  <span className="verified-label">
                    <Check size={13} /> Verified only
                  </span>
                </div>
                <div className="chart-summary">
                  <strong>
                    {session ? money(analytics.revenue_minor) : "—"}
                  </strong>
                </div>
                {analytics.recent_revenue_minor.length ? (
                  <div className="bar-chart" aria-label="Revenue chart">
                    {analytics.recent_revenue_minor.map((value, index) => (
                      <div
                        key={index}
                        style={
                          {
                            "--h": `${chartHeight(value, analytics.recent_revenue_minor)}%`,
                          } as CSSProperties
                        }
                      >
                        <span>{money(value)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-chart">
                    {session
                      ? "No confirmed payment activity yet."
                      : "Sign in to view verified activity."}
                  </div>
                )}
              </article>
              <article className="activity-card">
                <div className="card-heading">
                  <div>
                    <p className="eyebrow">Confirmed transactions</p>
                    <h2>Recent activity</h2>
                  </div>
                  <button
                    className="text-button"
                    onClick={() => setView("purchases")}
                  >
                    View all
                  </button>
                </div>
                {purchases.length ? (
                  <div className="activity-list">
                    {purchases.slice(0, 4).map((purchase) => (
                      <div className="activity-item" key={purchase.id}>
                        <div className="buyer-avatar">
                          <Wallet size={14} />
                        </div>
                        <div>
                          <strong>{shorten(purchase.buyer_wallet)}</strong>
                          <span>{purchase.link_title}</span>
                        </div>
                        <b>+{money(purchase.amount_minor)}</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-activity">
                    No verified purchases yet.
                  </div>
                )}
              </article>
            </section>
            <LinksSection
              links={filteredLinks}
              session={session}
              search={search}
              setSearch={setSearch}
              filter={filter}
              setFilter={setFilter}
              manageLink={manageLink}
              busy={busy}
              transactionsReady={chainReadiness?.paymentReady ?? false}
              transactionBlockers={chainReadiness?.blockers ?? ["GatePayments readiness checks are still loading."]}
              openCreate={openCreateLink}
              onEdit={openEditLink}
            />
          </>
        )}
        {!loading && view === "links" && (
          <LinksSection
            links={filteredLinks}
            session={session}
            search={search}
            setSearch={setSearch}
            filter={filter}
            setFilter={setFilter}
            manageLink={manageLink}
            busy={busy}
            transactionsReady={chainReadiness?.paymentReady ?? false}
            transactionBlockers={chainReadiness?.blockers ?? ["GatePayments readiness checks are still loading."]}
            openCreate={openCreateLink}
            onEdit={openEditLink}
          />
        )}
        {!loading && view === "purchases" && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Verified records</p>
                <h2>Purchases</h2>
              </div>
              <div
                className="purchase-switch"
                role="group"
                aria-label="Purchase history view"
              >
                <button
                  className={purchaseMode === "sales" ? "selected" : ""}
                  onClick={() => setPurchaseMode("sales")}
                >
                  Sales
                </button>
                <button
                  className={purchaseMode === "buying" ? "selected" : ""}
                  onClick={() => setPurchaseMode("buying")}
                >
                  My purchases
                </button>
              </div>
            </div>
            {visiblePurchases.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Content</th>
                      <th>Buyer wallet</th>
                      <th>Amount</th>
                      <th>Confirmed</th>
                      <th>Transaction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePurchases.map((purchase) => (
                      <tr key={purchase.id}>
                        <td>{purchase.link_title}</td>
                        <td>{shorten(purchase.buyer_wallet)}</td>
                        <td>{money(purchase.amount_minor)}</td>
                        <td>
                          {new Date(purchase.confirmed_at).toLocaleDateString()}
                        </td>
                        <td>
                          {chainReadiness?.mode === "local" ? (
                            shorten(purchase.tx_hash)
                          ) : (
                            <a
                              href={`https://amoy.polygonscan.com/tx/${purchase.tx_hash}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {shorten(purchase.tx_hash)}
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title={
                  purchaseMode === "sales"
                    ? "No confirmed sales"
                    : "No purchases yet"
                }
                description="Only purchases verified against a confirmed GatePayments PurchaseCompleted event appear here."
              />
            )}
          </section>
        )}
        {!loading && view === "analytics" && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Verified records</p>
                <h2>Analytics</h2>
              </div>
            </div>
            <div className="stats-grid">
              <Stat
                label="Confirmed revenue"
                value={session ? money(analytics.revenue_minor) : "—"}
                icon={<CircleDollarSign />}
              />
              <Stat
                label="Verified unlocks"
                value={session ? String(analytics.unlocks) : "—"}
                icon={<UnlockKeyhole />}
              />
              <Stat
                label="Checkout views"
                value={session ? String(analytics.checkout_views) : "—"}
                icon={<Activity />}
              />
              <Stat
                label="Conversion rate"
                value={
                  session && analytics.conversion_rate != null
                    ? `${analytics.conversion_rate.toFixed(1)}%`
                    : "—"
                }
                icon={<MousePointerClick />}
              />
            </div>
            <p className="muted-note">
              Conversion is confirmed purchases divided by recorded public
              checkout views. Only backend-verified purchases count.
            </p>
          </section>
        )}
        {!loading && view === "profile" && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Account</p>
                <h2>Profile & wallet</h2>
              </div>
            </div>
            {session ? (
              <div className="profile-panel">
                <p>
                  <strong>Email</strong>
                  <span>{session.user.email}</span>
                </p>
                <form onSubmit={saveProfile}>
                  <label className="field">
                    <span>Display name</span>
                    <input
                      value={profileName}
                      onChange={(event) => setProfileName(event.target.value)}
                      minLength={1}
                      maxLength={80}
                      required
                    />
                  </label>
                  <button className="primary-button" disabled={busy}>
                    Save profile
                  </button>
                </form>
                <p>
                  <strong>Creator wallet</strong>
                  <span>{profile?.wallet_address || "Not associated"}</span>
                </p>
                <button
                  className="primary-button"
                  onClick={connectCreatorWallet}
                  disabled={busy}
                >
                  <Wallet size={16} />
                  {profile?.wallet_address
                    ? "Verify wallet"
                    : "Associate wallet"}
                </button>
              </div>
            ) : (
              <EmptyState
                title="Sign in to manage your profile"
                description="Profile and wallet association require an authenticated account."
              />
            )}
          </section>
        )}
        {!loading && !session && supabase && (
          <section id="auth-panel" className="content-section auth-panel">
            <div>
              <p className="eyebrow">Creator account</p>
              <h2>
                {authMode === "sign-in"
                  ? "Sign in to Gate"
                  : "Create your account"}
              </h2>
              <p>Dashboard values load from verified records after sign-in.</p>
            </div>
            <form onSubmit={submitAuth}>
              {authMode === "sign-up" && (
                <label className="field">
                  <span>Display name</span>
                  <input
                    value={authName}
                    onChange={(event) => setAuthName(event.target.value)}
                    minLength={1}
                    maxLength={80}
                    required
                  />
                </label>
              )}
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(event) => setAuthEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  value={authPassword}
                  onChange={(event) => setAuthPassword(event.target.value)}
                  autoComplete={
                    authMode === "sign-in" ? "current-password" : "new-password"
                  }
                  minLength={8}
                  required
                />
              </label>
              <button className="primary-button" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : authMode === "sign-in"
                    ? "Sign in"
                    : "Create account"}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  setAuthMode(authMode === "sign-in" ? "sign-up" : "sign-in")
                }
              >
                {authMode === "sign-in"
                  ? "Need an account? Sign up"
                  : "Already registered? Sign in"}
              </button>
            </form>
          </section>
        )}
      </main>
      {modalOpen && (
        <div
          className="modal-backdrop open"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalOpen(false);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingLink ? "Link details" : "New content"}
                </p>
                <h2 id="modal-title">
                  {editingLink ? "Edit paid link" : "Create a paid link"}
                </h2>
              </div>
              <button
                className="icon-button"
                aria-label="Close"
                onClick={() => setModalOpen(false)}
              >
                <X />
              </button>
            </div>
            <form onSubmit={submitLink}>
              <label className="field">
                <span>Title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  minLength={3}
                  maxLength={100}
                  required
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={500}
                  rows={3}
                />
              </label>
              {!editingLink && (
                <label className="field">
                  <span>Protected file (max 25 MB)</span>
                  <input
                    type="file"
                    accept="application/pdf,image/*,text/plain,application/zip"
                    onChange={(event) =>
                      setFile(event.target.files?.[0] ?? null)
                    }
                    required
                  />
                </label>
              )}
              {!editingLink && (
                <div className="field-row">
                  <label className="field">
                    <span>Price in {chainReadiness?.tokenSymbol || "USDC"}</span>
                    <input
                      type="number"
                      min="0.01"
                      max="100000"
                      step="0.000001"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                      required
                    />
                  </label>
                  <label className="field">
                    <span>Slug</span>
                    <input
                      value={slug}
                      onChange={(event) =>
                        setSlug(
                          event.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9-]/g, "-"),
                        )
                      }
                      pattern="[a-z0-9-]{3,50}"
                      minLength={3}
                      maxLength={50}
                      placeholder="exam-guide"
                      required
                    />
                  </label>
                </div>
              )}
              {editingLink && (
                <label className="field">
                  <span>Price in {chainReadiness?.tokenSymbol || "USDC"}</span>
                  <input
                    type="number"
                    min="0.01"
                    max="100000"
                    step="0.000001"
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                    required
                  />
                </label>
              )}
              {!editingLink && (
                <p className="testnet-note">
                  New links are drafts. Publishing requires your associated
                  wallet and a verified GatePayments deployment. Testnet assets
                  have no real monetary value; local TestUSDC is not used on
                  Polygon Amoy.
                </p>
              )}
              <button
                className="primary-button modal-submit"
                type="submit"
                disabled={busy || !session}
              >
                {busy ? "Saving…" : editingLink ? "Save changes" : "Save draft"}
              </button>
            </form>
          </section>
        </div>
      )}
      {toast && (
        <div className="toast show" role="status">
          <Check size={16} />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}

function Brand() {
  return (
    <a className="brand" href="/" aria-label="Gate home">
      <span className="brand-mark">
        <span />
        <span />
      </span>
      <span>gate</span>
    </a>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <article className="stat-card">
      <div className="stat-heading">
        <span>{label}</span>
        {icon}
      </div>
      <strong>{value}</strong>
      <div className="stat-detail">
        <span>Configured network data</span>
      </div>
    </article>
  );
}

function LinksSection({
  links,
  session,
  search,
  setSearch,
  filter,
  setFilter,
  manageLink,
  busy,
  transactionsReady,
  transactionBlockers,
  openCreate,
  onEdit,
}: {
  links: ContentLink[];
  session: any;
  search: string;
  setSearch: (value: string) => void;
  filter: "all" | LinkStatus;
  setFilter: (value: "all" | LinkStatus) => void;
  manageLink: (
    item: ContentLink,
    action: "publish" | "pause" | "resume" | "archive",
  ) => void;
  busy: boolean;
  transactionsReady: boolean;
  transactionBlockers: string[];
  openCreate: () => void;
  onEdit: (item: ContentLink) => void;
}) {
  return (
    <section className="content-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Content</p>
          <h2>Your links</h2>
        </div>
        <div className="section-actions">
          <label className="search-box">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search links"
              aria-label="Search links"
            />
          </label>
          <select
            className="filter-select"
            value={filter}
            onChange={(event) => setFilter(event.target.value as typeof filter)}
            aria-label="Filter links"
          >
            <option value="all">All statuses</option>
            <option value="live">Live</option>
            <option value="draft">Draft</option>
            <option value="paused">Paused</option>
            <option value="archived">Archived</option>
          </select>
          {session && (
            <button className="filter-button" onClick={openCreate}>
              <Plus size={15} />
              <span>Create</span>
            </button>
          )}
        </div>
      </div>
      {session && !transactionsReady && (
        <p className="muted-note" role="status">
          Contract actions are disabled: {transactionBlockers.join(" ")}
        </p>
      )}
      {links.length ? (
        <div className="link-list">
          {links.map((item) => (
            <article className="link-row" key={item.id}>
              <div className="cover cover-green">
                <FileUp size={18} />
                <span>PRIVATE</span>
              </div>
              <div className="link-info">
                <div className="title-line">
                  <h3>{item.title}</h3>
                  <span className={`status ${item.status}`}>{item.status}</span>
                </div>
                <div className="meta">
                  <span>gate /p/{item.slug}</span>
                  <span className="dot">·</span>
                  <span>{new Date(item.created_at).toLocaleDateString()}</span>
                </div>
              </div>
              <div className="link-metric">
                <span>Price</span>
                <strong>{money(item.price_minor)}</strong>
              </div>
              <div className="row-actions">
                <button
                  className="icon-button"
                  aria-label={`Edit ${item.title}`}
                  title="Edit title and description"
                  onClick={() => onEdit(item)}
                >
                  <Pencil />
                </button>
                <button
                  className="icon-button copy-button"
                  aria-label="Copy public link"
                  title="Copy public link"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(`${window.location.origin}/p/${item.slug}`)
                      .then(() =>
                        window.dispatchEvent(
                          new CustomEvent("gate-toast", {
                            detail: "Public link copied.",
                          }),
                        ),
                      )
                      .catch(() => undefined);
                  }}
                >
                  <Copy />
                </button>
                {item.status === "draft" && (
                  <button
                    className="icon-button"
                    aria-label="Publish link"
                    title="Publish"
                    disabled={busy || !transactionsReady}
                    onClick={() => manageLink(item, "publish")}
                  >
                    <Check />
                  </button>
                )}
                {item.status === "live" && (
                  <button
                    className="icon-button"
                    aria-label="Pause link"
                    title="Pause"
                    disabled={busy || !transactionsReady}
                    onClick={() => manageLink(item, "pause")}
                  >
                    <Pause />
                  </button>
                )}
                {item.status === "paused" && (
                  <button
                    className="icon-button"
                    aria-label="Resume link"
                    title="Resume"
                    disabled={busy || !transactionsReady}
                    onClick={() => manageLink(item, "resume")}
                  >
                    <Check />
                  </button>
                )}
                {item.status !== "archived" && (
                  <button
                    className="icon-button"
                    aria-label="Archive link"
                    title="Archive"
                    disabled={busy || !transactionsReady}
                    onClick={() => manageLink(item, "archive")}
                  >
                    <Archive />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          title={
            search || filter !== "all" ? "No matching links" : "No links yet"
          }
          description={
            session
              ? "Create a draft and add a protected file to get started."
              : "Sign in to load your own links. Sample links and metrics are intentionally not shown."
          }
        />
      )}
    </section>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="empty-state">
      <Link2 size={20} />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

function ErrorBanner({
  message,
  onClose,
}: {
  message: string;
  onClose?: () => void;
}) {
  return (
    <div className="error-banner" role="alert">
      <span>{message}</span>
      {onClose && (
        <button
          className="icon-button"
          aria-label="Dismiss error"
          onClick={onClose}
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

function messageOf(error: unknown) {
  const code = (error as { code?: string | number })?.code;
  if (code === 4001 || code === "ACTION_REJECTED")
    return "The wallet request was rejected. No payment was submitted.";
  if (code === "INSUFFICIENT_FUNDS")
    return "Your wallet needs the configured network's gas token to pay the transaction fee.";
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

export default App;
