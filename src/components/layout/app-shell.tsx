"use client";
// Site-wide frame: top navigation (market status + Connect wallet at the right),
// page content, and a thumb-friendly bottom bar on phones.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Menu, Search, Settings, X } from "lucide-react";
import { NAV_ITEMS, MOBILE_NAV, SETTINGS_ITEM } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";
import { MarketStatus } from "./market-status";
import { SGLogo } from "@/components/brand/sg-logo";
import { ConnectWalletButton } from "@/components/wallet/connect-wallet";
import { useWalletPrompt } from "@/components/wallet/wallet-prompt";
import { useAuth } from "@/store/auth-provider";
import { useGainStore } from "@/store/gain-store";
import { stockService } from "@/services";
import { cn, formatUSD, timeAgo } from "@/lib/utils";
import { isMock } from "@/lib/config";
import { StockAvatar } from "@/components/gain/bits";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      {!isHome && <PreviewBanner />}
      <main className={cn("flex-1 pb-28 md:pb-10", !isHome && "px-4 pt-6 sm:px-6 lg:px-8")}>{children}</main>
      <MobileBar />
    </div>
  );
}

function TopNav() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [menu, setMenu] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(href + "/");
  useEffect(() => setMenu(false), [pathname]);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Stock Gains home">
          <SGLogo size={32} />
          <span className="font-display text-[14px] font-bold tracking-tight sm:text-[15px]">STOCK GAINS</span>
        </Link>

        <nav className="ml-2 hidden items-center gap-0.5 lg:flex" aria-label="Main">
          {NAV_ITEMS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={cn("relative whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition-colors", active(href) ? "text-fg" : "text-muted hover:text-fg")}
            >
              {active(href) && <motion.span layoutId="topnav-active" className="absolute inset-0 rounded-full bg-surface" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <span className="relative">{label}</span>
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <div className="hidden 2xl:block"><GlobalSearch /></div>
          <MarketStatus className="hidden xl:inline-flex" />
          <ThemeToggle className="hidden md:inline-flex" />
          <ThemeToggle size="icon" className="md:hidden" />
          <Notifications />
          <Link href={SETTINGS_ITEM.href} aria-label="Settings" className={cn("hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border hover:bg-surface lg:flex", active("/settings") && "bg-surface")}>
            <Settings className="h-4 w-4" />
          </Link>
          <button onClick={() => setMenu(!menu)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border hover:bg-surface lg:hidden" aria-label="Menu" aria-expanded={menu}>
            {menu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          {/* No wallet button on the homepage; on app pages it sits top-right */}
          {isHome ? (
            <Link href="/dashboard" className="hidden h-10 shrink-0 items-center whitespace-nowrap rounded-full bg-primary px-4 text-sm font-semibold text-primary-fg hover:shadow-glow sm:inline-flex">
              Open app
            </Link>
          ) : (
            <ConnectWalletButton />
          )}
        </div>
      </div>

      <AnimatePresence>
        {menu && (
          <motion.nav
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-border bg-bg lg:hidden" aria-label="Menu"
          >
            <div className="grid gap-1 p-3 sm:grid-cols-2">
              {[...NAV_ITEMS, SETTINGS_ITEM].map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold", active(href) ? "bg-surface text-fg" : "text-muted hover:bg-surface hover:text-fg")}>
                  <Icon className="h-4 w-4" />{label}
                </Link>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <MarketStatus />
              <span className="text-xs text-muted">Robinhood Chain</span>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

function MobileBar() {
  const pathname = usePathname();
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname === href || (href !== "/gain-orders" && pathname.startsWith(href + "/")) || (href === "/gain-orders" && pathname.startsWith("/gain-orders/") && pathname !== "/gain-orders/new"));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/95 pb-safe backdrop-blur md:hidden" aria-label="Quick">
      <div className="grid grid-cols-5 items-end">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          if ("primary" in item && item.primary) {
            return (
              <Link key={item.href} href={item.href} className="flex flex-col items-center gap-1 pb-2" aria-label="Set a gain">
                <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-fg shadow-glow"><Icon className="h-6 w-6" /></span>
                <span className="text-[11px] font-semibold text-primary">{item.label}</span>
              </Link>
            );
          }
          return (
            <Link key={item.href} href={item.href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold", active(item.href) ? "text-primary" : "text-muted")}>
              <Icon className="h-5 w-5" />{item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function GlobalSearch() {
  const { stocks } = useGainStore();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const results = useMemo(() => (q ? stockService.search(stocks, q).slice(0, 6) : []), [stocks, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (symbol: string) => { setQ(""); setOpen(false); router.push(`/stocks/${symbol}`); };

  return (
    <div className="relative w-56">
      <label className="flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-3.5 focus-within:border-primary">
        <Search className="h-4 w-4 text-muted" />
        <input
          ref={ref}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => e.key === "Enter" && results[0] && go(results[0].symbol)}
          placeholder="Search stocks"
          className="w-full bg-transparent text-sm focus:outline-none"
          aria-label="Search stocks"
        />
      </label>
      {open && results.length > 0 && (
        <ul className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl border border-border bg-bg py-1 shadow-lift">
          {results.map((s) => (
            <li key={s.id}>
              <button onMouseDown={() => go(s.symbol)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface">
                <StockAvatar stock={s} size={28} />
                <span className="flex-1 text-sm font-semibold">{s.symbol}</span>
                <span className="text-sm tabular">{formatUSD(s.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Notifications() {
  const { notifications, markNotificationsRead } = useGainStore();
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((n) => !n.read).length;
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border hover:bg-surface" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-fg">{unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-bg shadow-lift">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <p className="text-sm font-semibold">Notifications</p>
                {unread > 0 && <button onClick={() => markNotificationsRead()} className="text-xs font-semibold text-primary">Mark all read</button>}
              </div>
              <ul className="max-h-96 overflow-y-auto">
                {notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">You&apos;ll hear from us when a gain triggers.</li>}
                {notifications.map((n) => (
                  <li key={n.id} className="border-b border-border/60 last:border-0">
                    <Link href={n.orderId ? `/gain-orders/${n.orderId}` : "/activity"} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-surface">
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-primary")} />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{n.title}</span>
                        <span className="block text-xs text-muted">{n.body}</span>
                        <span className="mt-1 block text-[11px] text-muted">{timeAgo(n.createdAt)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function PreviewBanner() {
  const { isGuest, error, retry, signingIn } = useAuth();
  const { openConnect } = useWalletPrompt();
  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-3 border-b border-primary/30 bg-primary/10 px-5 py-2 text-center text-xs text-primary">
        <span>{error}</span>
        <button onClick={retry} className="font-semibold underline">Try again</button>
      </div>
    );
  }
  if (isGuest) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-dashed border-border bg-surface/60 px-5 py-2 text-center text-xs text-muted">
        <span>{signingIn ? "Confirm the sign-in in your wallet…" : "You're viewing sample data. Connect a wallet any time to set your own gain orders."}</span>
        {!signingIn && <button onClick={openConnect} className="font-semibold text-primary hover:underline">Connect wallet</button>}
      </div>
    );
  }
  if (!isMock()) return null;
  return (
    <div className="border-b border-dashed border-border bg-surface/60 px-5 py-2 text-center text-xs text-muted">
      {stockService.source.simulated ? "Demo mode: prices are simulated and no real orders are placed." : "Live prices. Order execution is still simulated, so no real trades are placed."}
    </div>
  );
}
