"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { getAppOrigin } from "@/core/config/app";
import type { PilotInput } from "@/modules/onboarding/contracts";

const measuredPages = new Set(["/", "/how-it-works", "/start", "/agent-setup", "/customer-service-chatbot", "/quote-request-form", "/pricing", "/demo", "/setup", "/privacy"]);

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
