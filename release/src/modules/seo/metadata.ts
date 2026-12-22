import type { Metadata, MetadataRoute } from "next";
import { getAppOrigin } from "@/core/config/app";
import { brandIdentity, brandWebsite } from "../../../brand-asset/manifest";

export const publicSiteName = brandIdentity.name;
export const siteDescription = brandWebsite.description;
export const publicPagePaths = ["/", "/how-it-works", "/agent-setup", "/customer-service-chatbot", "/quote-request-form", "/pricing", "/demo", "/setup"] as const;
export const howItWorksPage = {
  title: "AI Customer Service Agent for Brand Websites",
  description: "See how an AI customer service agent answers from approved product and policy information, hands off exceptions to your team, and prepares reviewed FAQ drafts.",
  path: "/how-it-works",
} as const;
// Public auth screens must be crawlable for crawlers to read their noindex metadata.
export const privatePagePrefixes = ["/dashboard", "/api/", "/modules", "/brand-assets", "/design-system", "/test-widget"] as const;

export function pageMetadata({ title: pageTitle, description = siteDescription, path, privatePage = false }: { title: string; description?: string; path?: string; privatePage?: boolean }): Metadata {
  const origin = getAppOrigin();
  const title = privatePage ? pageTitle : `${pageTitle} | ${publicSiteName}`;
  const canonical = path && !privatePage ? new URL(path, origin).toString() : undefined;
  return {
    metadataBase: new URL(origin),
    title, description,
    ...(canonical ? { alternates: { canonical } } : {}),
    // The session-aware account entry is crawlable, while /setup is the public guide.
    ...(privatePage || path === "/start" ? { robots: { index: false, follow: !privatePage } } : {}),
    openGraph: { title, description, images: [{ url: new URL("/opengraph-image", origin).toString(), width: 1200, height: 630, alt: "AI customer service for brand websites" }], type: "website", siteName: publicSiteName, ...(canonical ? { url: canonical } : {}) },
    twitter: { card: "summary_large_image", title, description, images: [new URL("/opengraph-image", origin).toString()] },
  };
}
export function siteRobots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: [...privatePagePrefixes] }, sitemap: `${getAppOrigin()}/sitemap.xml` };
}
export function siteSitemap(): MetadataRoute.Sitemap {
  return publicPagePaths.map(path => ({ url: new URL(path, getAppOrigin()).toString() }));
}
export function websiteSchema() {
  const url = new URL("/", getAppOrigin()).toString();
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": url + "#website", name: publicSiteName, url, inLanguage: "en" },
      {
        "@type": "Service",
        "@id": url + "#customer-service",
        name: "AI Customer Service for Ecommerce Brands",
        serviceType: "AI customer service",
        url,
        description: siteDescription,
        audience: { "@type": "BusinessAudience", audienceType: "Ecommerce and international brand teams" },
      },
    ],
  };
}
export function howItWorksSchema(faqItems: readonly { question: string; answer: string }[]) {
  const origin = getAppOrigin();
  const pageUrl = new URL(howItWorksPage.path, origin).toString();
  const homeUrl = new URL("/", origin).toString();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": pageUrl + "#webpage",
        url: pageUrl,
        name: howItWorksPage.title,
        description: howItWorksPage.description,
        inLanguage: "en",
        isPartOf: { "@id": homeUrl + "#website" },
      },
      {
        "@type": "FAQPage",
        "@id": pageUrl + "#faq",
        url: pageUrl,
        inLanguage: "en",
        mainEntity: faqItems.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };
}
export function serializeStructuredData(value: unknown): string { return JSON.stringify(value).replace(/</g, "\\u003c"); }
