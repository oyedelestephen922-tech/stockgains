import { Activity, BarChart3, CandlestickChart, Home, LayoutDashboard, Plus, Settings, Target, TrendingUp } from "lucide-react";

/** Top navigation (desktop) */
export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/stocks", label: "Stocks", icon: CandlestickChart },
  { href: "/gain-orders", label: "Gain Orders", icon: Target },
  { href: "/wells", label: "Wells (Earn)", icon: TrendingUp },
  { href: "/borrow", label: "Borrow Desk", icon: BarChart3 },
  { href: "/#token", label: "Meet $GAINS", icon: Activity },
] as const;

export const SETTINGS_ITEM = { href: "/settings", label: "Settings", icon: Settings } as const;

/** Mobile bottom bar: the centre button sets a gain */
export const MOBILE_NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/stocks", label: "Stocks", icon: CandlestickChart },
  { href: "/gain-orders/new", label: "Set gain", icon: Plus, primary: true },
  { href: "/gain-orders", label: "Orders", icon: Target },
  { href: "/gains", label: "Gains", icon: TrendingUp },
] as const;
