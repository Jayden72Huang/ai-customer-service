import { test } from "node:test";
import assert from "node:assert/strict";
import { safeReturnPath } from "../src/shared/security/redirect.ts";

test("login accepts local deep links and rejects cross-origin or recursive callback paths", () => {
  const origin = "https://getaicustomerservice.com";
  const path = "/dashboard/upgrade?checkout=returned&label=50%25#orders";
  assert.equal(safeReturnPath(path), path);
  assert.equal(safeReturnPath(origin + path, "/dashboard", origin), path);
  for (const invalid of [
    "https://ai-customer-service-neon.vercel.app/dashboard",
    "https://outside.example/dashboard",
    "https://fixture@getaicustomerservice.com/dashboard",
    "//outside.example", "/%252Foutside.example", "/%255Coutside.example",
    "/%6cogin", "/tmp%252f..%252fapi/auth", "/%252572egister", "/%09dashboard",
  ]) assert.equal(safeReturnPath(invalid, "/dashboard", origin), "/dashboard", invalid);
});
