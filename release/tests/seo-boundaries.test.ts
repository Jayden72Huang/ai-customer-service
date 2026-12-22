import { test } from "node:test";
import assert from "node:assert/strict";
import { brandWebsite } from "../brand-asset/manifest.ts";
import { loadModule } from "./support/load-module.ts";
type Seo = typeof import("../src/modules/seo/metadata");
test("SEO uses the configured origin and keeps private product surfaces out of the sitemap", () => {
  const previous = process.env.NEXT_PUBLIC_APP_URL; process.env.NEXT_PUBLIC_APP_URL = "https://brand.example";
  try {
    const seo = loadModule<Seo>("src/modules/seo/metadata.ts");
    assert.equal(seo.pageMetadata({ title: "Example", path: "/" }).alternates?.canonical, "https://brand.example/");
    const privatePage = seo.pageMetadata({ title: "Private", path: "/dashboard", privatePage: true });
    assert.equal((privatePage.robots as { index: boolean }).index, false);
    assert.equal(privatePage.alternates, undefined);
    const urls = Array.from(seo.siteSitemap(), page => page.url);
    assert.deepEqual(urls, [
      "https://brand.example/",
      "https://brand.example/how-it-works",
      "https://brand.example/agent-setup",
      "https://brand.example/customer-service-chatbot",
      "https://brand.example/quote-request-form",
      "https://brand.example/pricing",
      "https://brand.example/demo",
      "https://brand.example/setup",
    ]);
    const start = seo.pageMetadata({ title: "Start", path: "/start" });
    assert.equal((start.robots as { index: boolean }).index, false);
    assert.equal((start.robots as { follow: boolean }).follow, true);
    assert.equal(seo.pageMetadata({ title: "Demo", path: "/demo" }).robots, undefined);
    assert.equal(seo.siteRobots().sitemap, "https://brand.example/sitemap.xml");
    assert.ok(!seo.serializeStructuredData({ value: "</script><script>alert(1)</script>" }).includes("<"));
  } finally { if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL; else process.env.NEXT_PUBLIC_APP_URL = previous; }
});

test("the self-service URL remains compatible with existing brand profile consumers", () => {
  assert.equal(brandWebsite.paths.start, "/start");
  assert.equal(brandWebsite.paths.pilot, brandWebsite.paths.start);
  assert.match(brandWebsite.description, /self-service/i);
});
