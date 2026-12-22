import { LayoutDashboard, MessageSquare, BookOpen, Lightbulb, FileText, Settings, CreditCard } from "lucide-react";
export const consoleNavigation = [
  { href: "/dashboard", key: "nav.overview", icon: LayoutDashboard },
  { href: "/dashboard/conversations", key: "nav.conversations", icon: MessageSquare },
  { href: "/dashboard/knowledge", key: "nav.knowledge", icon: BookOpen },
  { href: "/dashboard/insights", key: "nav.insights", icon: Lightbulb },
  { href: "/dashboard/seo", key: "nav.seo", icon: FileText },
  { href: "/dashboard/settings", key: "nav.settings", icon: Settings },
  { href: "/dashboard/upgrade", key: "billing", icon: CreditCard },
] as const;
export function isConsoleDestination(pathname: string, href: string) {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
}
