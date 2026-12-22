"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { getAppOrigin, REPLYN_PUBLIC_ORIGIN } from "@/core/config/app";
import type { PilotInput } from "@/modules/onboarding/contracts";

const measuredPages = new Set(["/", "/how-it-works", "/start", "/agent-setup", "/customer-service-chatbot", "/quote-request-form", "/pricing", "/demo", "/setup", "/privacy"]);

// f.js reads location.href and document.referrer and listens for outbound clicks.
// Give it a blank document with only allowlisted paths, never the app's live URL.
function usePvuv(pathname: string, origin: string) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const publicPage = measuredPages.has(pathname);

  useEffect(() => {
    const localTest = process.env.NEXT_PUBLIC_PVUV_LOCAL_TEST === "1" &&
      ["127.0.0.1", "localhost"].includes(location.hostname);
    if (!publicPage || location.origin !== origin || (origin !== REPLYN_PUBLIC_ORIGIN && !localTest)) return;
    if (navigator.doNotTrack === "1" || ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)) return;

    const view = document.createElement("iframe");
    view.hidden = true;
    view.title = "Public page analytics";
    view.referrerPolicy = "no-referrer";
    view.src = "/pvuv-frame";
    view.onload = () => {
      const doc = view.contentDocument;
      const path = location.pathname;
      if (!doc || !view.isConnected || !measuredPages.has(path) || doc.location.pathname !== "/pvuv-frame") return;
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

function queueAnalyticsCommand(..._args: unknown[]) {
  const analyticsWindow = window as Window & { dataLayer?: unknown[] };
  (analyticsWindow.dataLayer ??= []).push(arguments);
}

export function trackPilotRequestSubmitted(source: PilotInput["source"]) {
  const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const origin = getAppOrigin();
  if (!measurementId || !/^G-[A-Z0-9]+$/.test(measurementId) ||
      window.location.origin !== origin || window.location.pathname !== "/start") return;

  queueAnalyticsCommand("event", "pilot_request_submitted", {
    send_to: measurementId,
    page_location: new URL("/start", origin).href,
    pilot_source: source,
  });
}

export function PublicAnalytics({ measurementId, origin }: { measurementId?: string; origin: string }) {
  const pathname = usePathname();
  usePvuv(pathname, origin);
  const enabled = !!measurementId && /^G-[A-Z0-9]+$/.test(measurementId) && measuredPages.has(pathname);
  const initialized = useRef(false);
  const [loadTag, setLoadTag] = useState(false);

  useEffect(() => {
    if (!enabled || window.location.origin !== origin) return;

    const page = new URL(pathname, origin).href;
    const referrer = document.referrer ? new URL(document.referrer).origin : "";
    const locationFields = { page_location: page, page_referrer: referrer };
    queueAnalyticsCommand("set", locationFields);
    if (!initialized.current) {
      queueAnalyticsCommand("js", new Date());
      queueAnalyticsCommand("config", measurementId, { ...locationFields, allow_google_signals: false, allow_ad_personalization_signals: false });
      initialized.current = true;
      setLoadTag(true);
      return;
    }
    queueAnalyticsCommand("event", "page_view", { ...locationFields, send_to: measurementId });
  }, [enabled, measurementId, origin, pathname]);

  if (!loadTag || !enabled) return null;
  return <Script src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" referrerPolicy="no-referrer" />;
}
