"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Globe, Menu, X } from "lucide-react";
import { translatedText } from "@/shared/i18n";
import { brandAssetUrl, resolveBrandAsset } from "@/shared/brand-asset";
import { brandIdentity } from "../../../brand-asset/manifest";
import { PublicLocaleProvider, usePublicLocale, type PublicLocaleMode } from "./public-locale";
import { brandPilot, brandPilotSupportLink } from "./brand-pilot";

const mindLogoAsset = resolveBrandAsset("website.mark");
const mindLogoSrc = brandAssetUrl(mindLogoAsset);

export function MindLogoMark({ size }: { size: "header" | "footer" }) {
  const frameClass =
    size === "header"
      ? "w-8 h-8 rounded-lg border border-white/10"
      : "w-5 h-5 rounded border border-white/10";
  return (
    <span
      className={`relative inline-block overflow-hidden bg-[#0a0a0f] shrink-0 ${frameClass}`}
      aria-hidden="true"
    >
      <Image
        src={mindLogoSrc}
        alt=""
        width={mindLogoAsset.width || 1254}
        height={mindLogoAsset.height || 1254}
        sizes="96px"
        priority={size === "header"}
        className="w-full h-full object-cover"
      />
    </span>
  );
}

export function PublicHeader() {
  const pathname = usePathname();
  const { locale, canToggle, toggleLocale } = usePublicLocale();
  const [mobileOpen, setMobileOpen] = useState(false);

  const t = (key: string) => translatedText(locale, key);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const navLinkClass = (active: boolean) =>
    `whitespace-nowrap text-xs xl:text-sm font-mono transition-colors uppercase tracking-wide xl:tracking-wider rounded focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2 ${
      active ? "text-white" : "text-white/60 hover:text-white"
    }`;

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/5 bg-[#0a0a0f]/80 backdrop-blur-xl">
      <nav aria-label={t("landing.nav_label")}>
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex shrink-0 items-center gap-5 xl:gap-6">
            <Link
              href="/"
              aria-label={`${brandIdentity.name} · ${t("landing.home_label")}`}
              className="flex items-center gap-1.5 sm:gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
            >
              <MindLogoMark size="header" />
              <span className="whitespace-nowrap text-base font-bold tracking-tight sm:text-lg">
                {brandIdentity.name}
              </span>
            </Link>
            <span className="hidden font-light text-white/20 lg:inline" aria-hidden="true">
              /
            </span>
            <div className="hidden lg:flex items-center gap-4 xl:gap-5">
              <Link href="/#features" className={navLinkClass(false)}>
                {t("landing.features")}
              </Link>
              <Link
                href="/how-it-works"
                aria-current={pathname === "/how-it-works" ? "page" : undefined}
                className={navLinkClass(pathname === "/how-it-works")}
              >
                {t("landing.nav_how_it_works")}
              </Link>
              <Link
                href="/setup"
                aria-current={pathname === "/setup" ? "page" : undefined}
                className={navLinkClass(pathname === "/setup")}
              >
                {t("landing.nav_setup_guide")}
              </Link>
              <Link
                href="/pricing"
                aria-current={pathname === "/pricing" ? "page" : undefined}
                className={navLinkClass(pathname === "/pricing")}
              >
                {t("landing.nav_pricing")}
              </Link>
              <Link href="/#faq" className={navLinkClass(false)}>
                {t("landing.nav_faq")}
              </Link>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {canToggle ? (
              <button
                type="button"
                onClick={toggleLocale}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 py-2 text-xs text-white/70 transition-colors hover:text-white sm:px-3 sm:text-sm focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
                aria-label={t("landing.lang_switch_label")}
                title={t("landing.lang_switch_label")}
              >
                <Globe className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
                <span lang={locale === "zh" ? "en" : "zh-CN"}>{t("landing.lang_switch")}</span>
              </button>
            ) : (
              <Link
                href="/?lang=zh"
                lang="zh-CN"
                aria-label={t("landing.zh_home_label")}
                title={t("landing.zh_home_label")}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 py-2 text-xs text-white/70 transition-colors hover:text-white sm:px-3 sm:text-sm focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
              >
                <Globe className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
                <span>{t("landing.zh_home")}</span>
              </Link>
            )}

            <Link
              href="/start"
              aria-label={t("landing.get_started")}
              aria-current={pathname === "/start" ? "page" : undefined}
              className="whitespace-nowrap rounded-full bg-gradient-to-r from-purple-600 to-purple-500 px-2.5 py-2 text-xs font-medium text-white shadow-lg shadow-purple-500/25 transition-all hover:from-purple-500 hover:to-purple-400 sm:px-5 sm:text-sm focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
            >
              <span className="sm:hidden">{t("landing.get_started_compact")}</span>
              <span className="hidden sm:inline">{t("landing.get_started")}</span>
            </Link>

            <Link
              href="/login"
              aria-current={pathname === "/login" ? "page" : undefined}
              className="whitespace-nowrap rounded-full border border-white/10 px-2.5 py-2 text-xs font-medium text-white/75 transition-all hover:bg-white/5 hover:text-white sm:px-5 sm:text-sm focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
            >
              {t("landing.login")}
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-controls="public-mobile-nav"
              aria-label={
                mobileOpen ? t("landing.mobile_menu_close") : t("landing.mobile_menu_open")
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/75 transition-colors hover:bg-white/5 hover:text-white lg:hidden focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            id="public-mobile-nav"
            className="border-t border-white/5 bg-[#0a0a0f]/95 px-4 py-4 backdrop-blur-xl lg:hidden"
          >
            <div className="flex flex-col gap-1">
              <Link
                href="/#features"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-mono uppercase tracking-wider text-white/75 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
              >
                {t("landing.features")}
              </Link>
              <Link
                href="/how-it-works"
                onClick={() => setMobileOpen(false)}
                aria-current={pathname === "/how-it-works" ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-sm font-mono uppercase tracking-wider transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2 ${
                  pathname === "/how-it-works" ? "bg-white/5 text-white" : "text-white/75"
                }`}
              >
                {t("landing.nav_how_it_works")}
              </Link>
              <Link
                href="/setup"
                onClick={() => setMobileOpen(false)}
                aria-current={pathname === "/setup" ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-sm font-mono uppercase tracking-wider transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2 ${
                  pathname === "/setup" ? "bg-white/5 text-white" : "text-white/75"
                }`}
              >
                {t("landing.nav_setup_guide")}
              </Link>
              <Link
                href="/pricing"
                onClick={() => setMobileOpen(false)}
                aria-current={pathname === "/pricing" ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-sm font-mono uppercase tracking-wider transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2 ${
                  pathname === "/pricing" ? "bg-white/5 text-white" : "text-white/75"
                }`}
              >
                {t("landing.nav_pricing")}
              </Link>
              <Link
                href="/#faq"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-mono uppercase tracking-wider text-white/75 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
              >
                {t("landing.nav_faq")}
              </Link>
              <Link
                href="/start"
                onClick={() => setMobileOpen(false)}
                aria-current={pathname === "/start" ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-sm font-mono uppercase tracking-wider transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2 ${
                  pathname === "/start" ? "bg-white/5 text-white" : "text-white/75"
                }`}
              >
                {t("landing.get_started")}
              </Link>
              <Link
                href="/privacy"
                onClick={() => setMobileOpen(false)}
                aria-current={pathname === "/privacy" ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-sm font-mono uppercase tracking-wider transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2 ${
                  pathname === "/privacy" ? "bg-white/5 text-white" : "text-white/75"
                }`}
              >
                {t("landing.nav_privacy")}
              </Link>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}

export function PublicFooter() {
  const pathname = usePathname();
  const { locale } = usePublicLocale();
  const t = (key: string) => translatedText(locale, key);

  const linkClass = (active: boolean) =>
    `transition-colors rounded focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2 ${
      active ? "text-white" : "hover:text-white"
    }`;

  return (
    <footer className="border-t border-white/5 py-8 px-6">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-sm text-white/65 font-mono">
        <Link
          href="/"
          className="flex items-center gap-2.5 transition-colors hover:text-white rounded focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
        >
          <MindLogoMark size="footer" />
          <span>{brandIdentity.name}</span>
        </Link>
        <nav aria-label={t("landing.footer_nav_label")} className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link
            href="/how-it-works"
            aria-current={pathname === "/how-it-works" ? "page" : undefined}
            className={linkClass(pathname === "/how-it-works")}
          >
            {t("landing.nav_how_it_works")}
          </Link>
          <Link
            href="/setup"
            aria-current={pathname === "/setup" ? "page" : undefined}
            className={linkClass(pathname === "/setup")}
          >
            {t("landing.nav_setup_guide")}
          </Link>
          <Link
            href="/start"
            aria-current={pathname === "/start" ? "page" : undefined}
            className={linkClass(pathname === "/start")}
          >
            {t("landing.get_started")}
          </Link>
          <Link href="/pricing" aria-current={pathname === "/pricing" ? "page" : undefined} className={linkClass(pathname === "/pricing")}>
            {t("landing.nav_pricing")}
          </Link>
          <Link href="/terms" aria-current={pathname === "/terms" ? "page" : undefined} className={linkClass(pathname === "/terms")}>
            {t("landing.nav_terms")}
          </Link>
          <Link
            href="/privacy"
            aria-current={pathname === "/privacy" ? "page" : undefined}
            className={linkClass(pathname === "/privacy")}
          >
            {t("landing.nav_privacy")}
          </Link>
          <a href={brandPilotSupportLink} className={linkClass(false)}>
            {t("landing.nav_support")} · {brandPilot.supportEmail}
          </a>
        </nav>
      </div>
      {(pathname === "/" || pathname === "/start") && (
        <div className="max-w-7xl mx-auto mt-4">
          <a
            href="https://www.usefuturestack.com/tools/replyn"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block rounded focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
          >
            <Image
              src="https://www.usefuturestack.com/api/widgets/embed-image/v1/featured.svg?preview=top&theme=dark&upvotes=false"
              alt="ReplyN on FutureStack"
              width={206}
              height={56}
              unoptimized
            />
          </a>
        </div>
      )}
    </footer>
  );
}

export function PublicSiteShell({
  children,
  localeMode = "bilingual",
  headerOffset = true,
}: {
  children: ReactNode;
  localeMode?: PublicLocaleMode;
  headerOffset?: boolean;
}) {
  return (
    <PublicLocaleProvider mode={localeMode}>
      <div className="min-h-screen flex flex-col bg-[#0a0a0f] text-white overflow-x-clip">
        <PublicHeader />
        <div
          className={
            headerOffset
              ? "flex-1 flex flex-col pt-16 sm:pt-[72px]"
              : "flex-1 flex flex-col"
          }
        >
          {children}
        </div>
        <PublicFooter />
      </div>
    </PublicLocaleProvider>
  );
}
