import { test } from "node:test";
import assert from "node:assert/strict";
import { hash } from "bcryptjs";
import { loadModule } from "./support/load-module.ts";
type Credentials = typeof import("../src/modules/identity/server/credentials");

test("credentials support historical email casing but reject ambiguous and OAuth-only accounts", async () => {
  const passwordHash = await hash("unit-password", 4);
  let rows = [{ id: "unit-user", email: "Person@Example.com", name: "Unit", membership: "free", password_hash: passwordHash }];
  const credentials = loadModule<Credentials>("src/modules/identity/server/credentials.ts", { "@/core/database": { getDb: () => async (parts: TemplateStringsArray, email: string) => { assert.match(parts.join("?"), /lower\(email\)/); assert.equal(email, "person@example.com"); return rows; } } });
  assert.equal((await credentials.authenticateCredentials({ email: " PERSON@example.COM ", password: "unit-password" }))?.id, "unit-user");
  assert.equal(await credentials.authenticateCredentials({ email: "person@example.com", password: "wrong" }), null);
  rows = [...rows, { ...rows[0], id: "ambiguous-user" }];
  assert.equal(await credentials.authenticateCredentials({ email: "person@example.com", password: "unit-password" }), null);
  rows = [{ ...rows[0], password_hash: "oauth-no-password" }];
  assert.equal(await credentials.authenticateCredentials({ email: "person@example.com", password: "unit-password" }), null);
  assert.equal(await credentials.authenticateCredentials({ email: 42, password: "unit-password" }), null);
});
