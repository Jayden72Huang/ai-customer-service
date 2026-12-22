import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = new URL(process.argv[2]);
assert.ok(["127.0.0.1", "localhost"].includes(origin.hostname), "Use only a loopback candidate");
const get = (path: string) => fetch(new URL(path, origin), { redirect: "manual" });
const cookies = new Map<string, string>();
function retain(response: Response) {
  for (const cookie of response.headers.getSetCookie()) {
    const [pair] = cookie.split(";");
    const split = pair.indexOf("=");
    if (split > 0) cookies.set(pair.slice(0, split), pair.slice(split + 1));
  }
}
const cookieHeader = () => Array.from(cookies, ([name, value]) => name + "=" + value).join("; ");
const callback = "/dashboard/upgrade?mode=smoke";

const protectedPage = await get(callback);
assert.equal(protectedPage.status, 307);
const login = new URL(protectedPage.headers.get("location")!, origin);
assert.equal(login.pathname, "/login");
assert.equal(login.searchParams.get("callbackUrl"), callback);
assert.equal((await get("/login")).status, 200);
assert.equal((await get("/register")).status, 200);

const email = "replyn-register-" + randomUUID() + "@example.test";
const password = "replyn-loopback-registration-fixture";
const registration = await fetch(new URL("/api/auth/register", origin), {
  method: "POST", headers: { "content-type": "application/json", origin: origin.origin },
  body: JSON.stringify({ email, password, name: "ReplyN verification" }),
});
assert.equal(registration.status, 200);
const { user } = await registration.json();
const csrf = await get("/api/auth/csrf");
retain(csrf);
const { csrfToken } = await csrf.json();
const credentials = await fetch(new URL("/api/auth/callback/credentials", origin), {
  method: "POST", redirect: "manual",
  headers: { "content-type": "application/x-www-form-urlencoded", "x-auth-return-redirect": "1", cookie: cookieHeader() },
  body: new URLSearchParams({ csrfToken, email, password, callbackUrl: callback }),
});
assert.equal(credentials.status, 200);
retain(credentials);
const returning = new URL((await credentials.json()).url);
assert.equal(returning.pathname + returning.search, callback);
const session = await fetch(new URL("/api/auth/session", origin), { headers: { cookie: cookieHeader() } });
assert.equal((await session.json()).user.id, user.id);
assert.equal((await fetch(new URL(callback, origin), { redirect: "manual", headers: { cookie: cookieHeader() } })).status, 200);
const checkoutUrl = new URL("/api/billing/checkout", origin);
const purchase = { method: "POST", body: JSON.stringify({ planId: "brand-pilot-30-day" }) };
const headers = { "content-type": "application/json", "idempotency-key": randomUUID(), origin: origin.origin };
assert.equal((await fetch(checkoutUrl, { ...purchase, headers })).status, 401);
assert.equal((await fetch(checkoutUrl, { ...purchase, headers: { ...headers, origin: "https://outside.example", cookie: cookieHeader() } })).status, 403);
const unaffiliated = await fetch(checkoutUrl, { ...purchase, headers: { ...headers, cookie: cookieHeader() } });
assert.ok([403, 503].includes(unaffiliated.status));
const widget = await get("/api/widget?api_key=replyn-fixture-widget");
assert.equal(widget.status, 200);
assert.equal(widget.headers.get("access-control-allow-origin"), "*");
assert.equal((await get("/widget.js")).status, 200);
assert.equal((await get("/api/v1/me")).status, 401);

const authenticated = { "content-type": "application/json", origin: origin.origin, cookie: cookieHeader() };
const createdSite = await fetch(new URL("/api/sites", origin), {
  method: "POST", headers: authenticated, body: JSON.stringify({ name: "Integration fixture" }),
});
assert.equal(createdSite.status, 201);
const { site } = await createdSite.json();
const issued = await fetch(new URL("/api/integrations/credentials", origin), {
  method: "POST", headers: { ...authenticated, "idempotency-key": randomUUID() },
  body: JSON.stringify({ site_id: site.id, name: "Loopback test credential", scopes: ["sites:read"], duration_days: 1 }),
});
assert.equal(issued.status, 201);
const { credential, secret } = await issued.json();
const installed = await fetch(new URL("/api/v1/me", origin), { headers: { authorization: "Bearer " + secret } });
assert.equal(installed.status, 200);
assert.equal((await installed.json()).siteId, site.id);
const revoked = await fetch(new URL("/api/integrations/credentials/" + credential.id, origin), {
  method: "DELETE", headers: authenticated,
});
assert.equal(revoked.status, 200);
assert.equal((await fetch(new URL("/api/v1/me", origin), { headers: { authorization: "Bearer " + secret } })).status, 401);
console.log(JSON.stringify({ registration: registration.status, credentials: credentials.status, callback, session: session.status,
  unaffiliatedCheckout: unaffiliated.status, widget: widget.status, installedApiWithoutToken: 401, installedApi: installed.status }));
