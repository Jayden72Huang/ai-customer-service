"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { REPLYN_PUBLIC_ORIGIN } from "@/core/config/app";
import type { PilotInput } from "@/modules/onboarding/contracts";
import { resolvePilotSource } from "@/modules/onboarding/pilot-source";
import { analyticsDenied, configureGoogle, landingFields } from "./attribution";

// Never read a potentially personalized or stale document title during navigation.
const measuredPages = new Map([
  ["/", "AI Customer Service for Ecommerce Brands"],
  ["/how-it-works", "AI Customer Service Agent for Brand Websites"],
  ["/start", "Get Started with AI Customer Service"],
  ["/agent-setup", "AI Customer Service MCP, Skills & API"],
  ["/customer-service-chatbot", "Customer Service Chatbot Guide for Ecommerce"],
  ["/quote-request-form", "Free Quote Request Form Template for Wholesale"],
  ["/pricing", "AI Customer Service Pricing for Ecommerce"],
  ["/demo", "AI Customer Service Demo for an Online Store"],
  ["/setup", "Set Up Your AI Customer Service"],
  ["/privacy", "Privacy"],
]);

// f.js reads location.href and document.referrer and listens for outbound clicks.
// Give it a blank document with only allowlisted paths, never the app's live URL.
function usePvuv(pathname: string, origin: string) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const publicPage = measuredPages.has(pathname);

  useEffect(() => {
    const localTest = process.env.NEXT_PUBLIC_PVUV_LOCAL_TEST === "1" &&
      ["127.0.0.1", "localhost"].includes(location.hostname);
    if (!publicPage || location.origin !== origin || (origin !== REPLYN_PUBLIC_ORIGIN && !localTest)) return;

    const view = document.createElement("iframe");
    view.hidden = true;
    view.title = "Public page analytics";
    view.referrerPolicy = "no-referrer";
    view.src = "/pvuv-frame";
    view.onload = () => {
      const doc = view.contentDocument;
      const path = location.pathname;
      if (!doc || !view.isConnected || !permitted() || !measuredPages.has(path) || doc.location.pathname !== "/pvuv-frame") return;
      doc.defaultView!.history.replaceState(null, "", path);
      const tag = doc.createElement("script");
      tag.defer = true;
      tag.src = "https://www.pvuv.ai/f.js";
      tag.referrerPolicy = "no-referrer";
      tag.dataset.site = "BPqmfL5C";
      tag.dataset.api = "https://in.pvuv.ai";
      tag.dataset.cookieless = "always";
      tag.dataset.sensors = "off";
      tag.dataset.downloads = "off";
      tag.dataset.exitIntent = "off";
      doc.head.appendChild(tag);
      frame.current = view;
    };
    document.body.appendChild(view);
    return () => {
      view.onload = null;
      view.remove();
      frame.current = null;
    };
  }, [publicPage, origin]);

  useEffect(() => {
    // The official SPA listener counts each path change. No manual pageview.
    const target = frame.current?.contentWindow;
    if (target && measuredPages.has(pathname) && target.location.pathname !== pathname) {
      target.history.replaceState(null, "", pathname);
    }
  }, [pathname]);
}

type AnalyticsWindow = Window & { dataLayer?: unknown[] };

function permitted(id?: string) {
  return !Reflect.get(window, "ga-disable-" + id) &&
    !analyticsDenied(navigator, (window as AnalyticsWindow).dataLayer);
}

export function trackPilotRequestSubmitted(source: PilotInput["source"]) {
  if (location.pathname === "/start") {
    window.dispatchEvent(new CustomEvent("replyn:pilot-submitted", { detail: resolvePilotSource(source) }));
  }
}

function startGoogle(id: string, origin: string) {
  const view = document.createElement("iframe");
  view.hidden = true;
  view.title = "Google Analytics";
  view.referrerPolicy = "no-referrer";
  view.src = "/ga-frame";
  const queue: IArguments[] = [];
  const command: (...args: unknown[]) => void = function () {
    queue.push(arguments);
  };
  const landing = landingFields(location.search, document.referrer);
  let previous = "";
  let page = "";
  let fields = {};
  configureGoogle(command, id, landing);
  view.onload = () => {
    const doc = view.contentDocument;
    if (!doc || !view.isConnected || !permitted(id) || !measuredPages.has(location.pathname) ||
        doc.location.pathname !== "/ga-frame") return;
    const target = doc.defaultView as AnalyticsWindow;
    // No further history mutations in this frame. Only explicit page_view events.
    target.history.replaceState(null, "", location.pathname);
    target.dataLayer = queue;
    const script = doc.createElement("script");
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    doc.head.appendChild(script);
  };
  document.body.appendChild(view);

  function event(name: string, extra = {}) {
    if (page && location.pathname === page && permitted(id)) {
      command("event", name, { ...fields, ...extra, send_to: id });
    }
  }
  function click(e: MouseEvent) {
    const link = e.target instanceof Element && e.target.closest("a");
    if (!link || link.origin !== origin) return;
    if (link.pathname === "/start" && page !== "/start") event("start_click");
    if (page === "/start" && link.pathname === "/register") event("create_account_click");
    if (page === "/start" && link.pathname === "/dashboard/onboarding") event("continue_setup_click");
  }
  function quotePreview() {
    if (page === "/quote-request-form") event("quote_preview_created");
  }
  function pilot(e: Event) {
    if (page === "/start") event("pilot_request_submitted", { pilot_source: resolvePilotSource((e as CustomEvent).detail) });
  }
  document.addEventListener("click", click, true);
  window.addEventListener("replyn:quote-preview", quotePreview);
  window.addEventListener("replyn:pilot-submitted", pilot);
  return {
    visit(path: string) {
      if (page === path || !measuredPages.has(path)) return;
      page = path;
      fields = {
        ...landing,
        page_location: origin + path,
        page_referrer: previous || landing.page_referrer,
        page_title: measuredPages.get(path) + " | ReplyN",
      };
      event("page_view");
      previous = origin + path;
    },
    dispose() {
      view.onload = null;
      view.remove();
      document.removeEventListener("click", click, true);
      window.removeEventListener("replyn:quote-preview", quotePreview);
      window.removeEventListener("replyn:pilot-submitted", pilot);
    },
  };
}

export function PublicAnalytics({ measurementId, origin }: { measurementId?: string; origin: string }) {
  const pathname = usePathname();
  const allowed = typeof window !== "undefined" && location.origin === origin &&
    measuredPages.has(pathname) && permitted(measurementId);
  usePvuv(allowed ? pathname : "", origin);
  const google = useRef<ReturnType<typeof startGoogle> | null>(null);
  useEffect(() => {
    if (!allowed || !measurementId || !/^G-[A-Z0-9]+$/.test(measurementId) ||
        (origin !== REPLYN_PUBLIC_ORIGIN && !["127.0.0.1", "localhost"].includes(location.hostname))) return;
    const tracker = startGoogle(measurementId, origin);
    google.current = tracker;
    return () => {
      tracker.dispose();
      google.current = null;
    };
  }, [allowed, measurementId, origin]);
  useEffect(() => {
    google.current?.visit(pathname);
  }, [pathname, allowed, measurementId, origin]);
  return null;
}
