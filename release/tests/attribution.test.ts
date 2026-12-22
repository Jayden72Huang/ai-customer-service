import { test } from "node:test";
import assert from "node:assert/strict";
import { analyticsDenied, landingFields } from "../src/surfaces/website/attribution.ts";

test("only registered campaign codes and a public referring domain reach GA", () => {
  assert.deepEqual(landingFields("?utm_source=WeChat&utm_medium=community&utm_campaign=brand_support_pilot&ref=futurestack&email=test", "https://buyer.google.com/path?id=private#secret"), {
    campaign_source: "wechat", campaign_medium: "community", campaign_name: "brand_support_pilot",
    referral_code: "futurestack", page_referrer: "https://google.com/",
  });
  assert.deepEqual(landingFields("?ref=saashub", ""), { campaign_source: "saashub", campaign_medium: "referral", referral_code: "saashub", page_referrer: "" });
});

test("reject ambiguous, unknown and personal values including private referrers", () => {
  for (const url of ["invalid", "https://google.com.evil.test/", "https://user@google.com/", "https://getaicustomerservice.com/login", "http://127.0.0.1", "file:///tmp/path"]) {
    assert.deepEqual(landingFields("?utm_source=google&utm_source=bing&utm_campaign=acct123&utm_medium=user%40example.com&ref=secret&utm_term=test", url), { page_referrer: "" });
  }
});

test("privacy signals override consent and consent updates supersede defaults", () => {
  const deny = ["consent", "default", { analytics_storage: "denied" }];
  const grant = ["consent", "update", { analytics_storage: "granted" }];
  assert.equal(analyticsDenied({} as Navigator, [deny]), true);
  assert.equal(analyticsDenied({} as Navigator, [deny, grant]), false);
  assert.equal(analyticsDenied({ doNotTrack: "1" } as Navigator, [grant]), true);
  assert.equal(analyticsDenied(Object.assign({} as Navigator, { globalPrivacyControl: true }), [grant]), true);
});
