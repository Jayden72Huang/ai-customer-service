"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { Globe, LogOut, User } from "lucide-react";
import { BrandIdentity } from "@/shared/brand-asset";
import { Button } from "@/shared/ui/button";
import { cn } from "@/lib/utils";
import { consoleNavigation, isConsoleDestination } from "./navigation";

export function ConsoleFrame({ pathname, locale, t, siteSwitcher, account, onSignOut, onLanguageChange, children }: {
  pathname: string; locale: "zh" | "en"; t: (key: string) => string; siteSwitcher: ReactNode;
  account?: { name?: string | null; email?: string | null }; onSignOut: () => void; onLanguageChange: () => void; children: ReactNode;
}) {
  return <div className="flex min-h-dvh flex-col bg-background md:h-dvh md:flex-row md:overflow-hidden">
    <a href="#console-content" className="sr-only z-50 rounded-lg bg-card p-3 text-ring focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{locale === "zh" ? "跳到主要内容" : "Skip to content"}</a>
    <aside className="flex shrink-0 flex-col border-b border-border bg-card md:w-60 md:border-r md:border-b-0" aria-label={locale === "zh" ? "工作台导航" : "Workspace navigation"}>
      <div className="border-b border-border p-4"><Link href="/dashboard" aria-label={locale === "zh" ? "返回总览" : "Back to overview"}><BrandIdentity /></Link></div>
      {siteSwitcher}
      <nav className="flex gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col md:overflow-y-auto" aria-label={locale === "zh" ? "功能导航" : "Product navigation"}>
        {consoleNavigation.map(item => <Link key={item.href} href={item.href} aria-current={isConsoleDestination(pathname, item.href) ? "page" : undefined} className={cn("flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", isConsoleDestination(pathname, item.href) ? "bg-primary/15 text-ring" : "text-muted-foreground hover:bg-muted hover:text-foreground")}><item.icon size={16} strokeWidth={1.5} aria-hidden="true" /><span className="whitespace-nowrap">{item.key === "billing" ? (locale === "zh" ? "套餐与账单" : "Plans & billing") : t(item.key)}</span></Link>)}
      </nav>
      <footer className="flex items-center gap-2 border-t border-border p-3 md:block md:space-y-3">
        {account && <div className="flex min-w-0 flex-1 items-center gap-2 px-2"><User size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" /><div className="min-w-0"><p className="truncate text-xs font-medium">{account.name || account.email}</p>{account.name && <p className="truncate text-[11px] text-muted-foreground">{account.email}</p>}</div></div>}
        <div className="flex gap-1"><Button variant="ghost" className="md:flex-1" onClick={onSignOut}><LogOut size={14} />{t("nav.signout")}</Button><Button variant="ghost" onClick={onLanguageChange} aria-label={locale === "zh" ? "Switch to English" : "切换到中文"}><Globe size={14} />{t("lang.switch")}</Button></div>
      </footer>
    </aside>
    <main id="console-content" tabIndex={-1} className="min-w-0 flex-1 p-4 outline-none md:overflow-y-auto md:p-8">{children}</main>
  </div>;
}
