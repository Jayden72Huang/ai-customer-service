"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { SiteContext, createT, type SiteData } from "@/modules/sites/client/site-context";
import { SiteSwitcher } from "@/modules/sites/components/site-switcher";
import { requestJson } from "@/shared/http/client";
import { getStoredLocale, setStoredLocale, type Locale } from "@/shared/i18n";
import type { MembershipTier } from "@/shared/contracts/legacy";
import { Button } from "@/shared/ui/button";
import { InlineFeedback } from "@/shared/ui/feedback";
import { ConsoleFrame } from "./console-frame";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [sites, setSites] = useState<SiteData[]>([]);
  const [currentSiteId, setCurrentSiteId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [membership, setMembership] = useState<MembershipTier>("free");
  const [membershipError, setMembershipError] = useState(false);
  const [locale, setLocale] = useState<Locale>("en");
  const t = createT(locale);
  function changeLocale(next: Locale) { setLocale(next); setStoredLocale(next); }
  function persistSelection(site: SiteData | undefined) {
    try {
      if (site) { localStorage.setItem("current_site_id", site.id); localStorage.setItem("site_data", JSON.stringify(site)); }
      else { localStorage.removeItem("current_site_id"); localStorage.removeItem("site_data"); }
    } catch { /* Selection still works when browser storage is unavailable. */ }
  }
  function switchSite(id: string) {
    const site = sites.find(item => item.id === id);
    if (!site) return;
    persistSelection(site); setCurrentSiteId(id);
  }
  const loadSite = useCallback(async () => {
    const [siteResult, membershipResult] = await Promise.allSettled([
      requestJson<{ sites: SiteData[] }>("/api/sites", { cache: "no-store" }),
      requestJson<{ membership: MembershipTier }>("/api/user/membership", { cache: "no-store" }),
    ]);
    if (siteResult.status === "fulfilled") {
      const nextSites = siteResult.value.sites;
      let stored: string | null = null;
      try { stored = localStorage.getItem("current_site_id"); } catch { /* Use the first authorized site. */ }
      const selected = nextSites.find(site => site.id === stored) || nextSites[0];
      persistSelection(selected); setSites(nextSites); setCurrentSiteId(selected?.id || ""); setError("");
    } else { setError(siteResult.reason instanceof Error ? siteResult.reason.message : "Workspace could not be loaded"); }
    if (membershipResult.status === "fulfilled") { setMembership(membershipResult.value.membership); setMembershipError(false); }
    else { setMembership("free"); setMembershipError(true); }
    setLoading(false);
  }, []);
  useEffect(() => { setLocale(getStoredLocale()); void loadSite(); }, [loadSite]);
  return <SiteContext.Provider value={{ siteId: currentSiteId, hasSite: sites.length > 0, sites, currentSite: sites.find(site => site.id === currentSiteId) || null, switchSite, membership, locale, setLocale: changeLocale, t, refreshSite: loadSite }}>
    <ConsoleFrame pathname={pathname} locale={locale} t={t} account={session?.user} onSignOut={() => { persistSelection(undefined); void signOut({ callbackUrl: "/login" }); }} onLanguageChange={() => changeLocale(locale === "zh" ? "en" : "zh")} siteSwitcher={<SiteSwitcher sites={sites} selectedId={currentSiteId} onChange={switchSite} loading={loading} locale={locale} />}>
      {loading ? <InlineFeedback busy>{locale === "zh" ? "正在读取工作台…" : "Loading workspace…"}</InlineFeedback> : error ? <div className="space-y-4"><InlineFeedback tone="danger">{error}</InlineFeedback><Button variant="outline" onClick={() => { setLoading(true); void loadSite(); }}>{locale === "zh" ? "重试" : "Retry"}</Button></div> : <>{membershipError && <div className="mb-5"><InlineFeedback tone="warning">{locale === "zh" ? "暂时无法确认服务权益，请刷新后重试。" : "Service access could not be verified. Please refresh and retry."}</InlineFeedback></div>}{children}</>}
    </ConsoleFrame>
  </SiteContext.Provider>;
}
