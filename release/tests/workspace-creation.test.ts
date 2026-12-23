import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { loadModule } from "./support/load-module.ts";

type Sites = typeof import("../src/modules/sites/server/sites-handlers");

test("workspace creation counts only a committed insert and isolates owner retries", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE sites (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, domain text,
      owner_id uuid NOT NULL, settings jsonb NOT NULL, created_at timestamptz DEFAULT now()
    )`);
    const sql = async (parts: TemplateStringsArray, ...values: unknown[]) =>
      (await db.query(parts.reduce((s, part, i) => s + (i ? "$" + i : "") + part, ""), values)).rows;
    let owner: string = randomUUID();
    const sites = loadModule<Sites>("src/modules/sites/server/sites-handlers.ts", {
      "@/core/auth/server": { auth: async () => ({ user: { id: owner } }) },
      "@/core/database": { getDb: () => sql },
    });
    const key = randomUUID();
    const post = (name = "Example", token: string = key) => sites.POST(new Request("https://example.org/api/sites", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { "Idempotency-Key": token } : {}) },
      body: JSON.stringify({ name, domain: "example.org" }),
    }));
    const created = await Promise.all([post(), post()]);
    assert.deepEqual(created.map(r => r.status).sort(), [200, 201]);
    const { sites: stored } = await (await sites.GET()).json();
    assert.equal(stored.length, 1);
    for (const response of created) {
      assert.deepEqual(await response.json(), { site: { id: stored[0].id } });
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    }
    assert.equal((await post("Changed")).status, 409);
    assert.equal((await post("Example", "invalid")).status, 400);
    owner = randomUUID();
    assert.equal((await post()).status, 201);
    const other = await (await sites.GET()).json();
    assert.equal(other.sites.length, 1);
    assert.notEqual(other.sites[0].id, stored[0].id);
    assert.equal((await post("Legacy", "")).status, 201);
    owner = "";
    assert.equal((await post()).status, 401);
  } finally {
    await db.close();
  }
});
