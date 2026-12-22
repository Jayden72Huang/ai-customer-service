import { spawn } from "node:child_process";
import { createPublicKey, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setupLocalSandbox } from "./setup-local-sandbox.ts";

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Use a fixed loopback port");
const origin = "http://127.0.0.1:" + port;
const canonical = process.argv.includes("--canonical");
const testKeyFile = process.env.REPLYN_WAFFO_TEST_KEY_FILE;
const listenerPublicKeyFile = process.env.REPLYN_WAFFO_LISTENER_PUBLIC_KEY_FILE;
const authOrigin = canonical ? "https://getaicustomerservice.com" : origin;
if (canonical && testKeyFile) throw new Error("Run Test Mode on the loopback origin");
if (listenerPublicKeyFile && !testKeyFile) throw new Error("A listener key requires the Waffo Test Mode configuration");
const listenerPublicKey = listenerPublicKeyFile
  ? createPublicKey(await readFile(listenerPublicKeyFile, "utf8")).export({ format: "pem", type: "spki" }).toString()
  : undefined;
await setupLocalSandbox();
const paymentTest = testKeyFile ? {
  BILLING_ENABLED: "true",
  BILLING_PROVIDER: "waffo",
  WAFFO_ENVIRONMENT: "test",
  WAFFO_PILOT_CHECKOUT_ENABLED: "true",
  WAFFO_TEST_RETURN_ORIGIN: "https://getaicustomerservice.com",
  WAFFO_STORE_ID: process.env.WAFFO_STORE_ID,
  WAFFO_MERCHANT_ID: process.env.WAFFO_MERCHANT_ID,
  WAFFO_PILOT_PRODUCT_ID: process.env.WAFFO_PILOT_PRODUCT_ID,
  WAFFO_PRIVATE_KEY: await readFile(testKeyFile, "utf8"),
  WAFFO_WEBHOOK_TEST_PUBLIC_KEY: listenerPublicKey,
} : {};
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
  stdio: "inherit",
  env: {
    PATH: process.env.PATH, LANG: process.env.LANG, TERM: process.env.TERM,
    NODE_ENV: "development", NODE_OPTIONS: "--no-experimental-webstorage",
    APP_LOCAL_SANDBOX: "true", DATABASE_URL: "postgresql://local-sandbox-unused",
    REPLYN_LOCAL_SANDBOX_RUN_ID: process.env.REPLYN_LOCAL_SANDBOX_RUN_ID,
    AUTH_SECRET: randomBytes(32).toString("hex"), AUTH_URL: authOrigin, NEXT_PUBLIC_APP_URL: authOrigin,
    AUTH_GITHUB_ID: "replyn-fixture-github", AUTH_GITHUB_SECRET: "replyn-fixture-only",
    BILLING_SCHEMA_READY: "true", WAFFO_PILOT_SCHEMA_READY: "true",
    CHAT_LIMITS_READY: "true", PILOT_REQUESTS_READY: "true", INTEGRATIONS_SCHEMA_READY: "true", ONBOARDING_SCHEMA_READY: "true",
    ...paymentTest,
  },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => child.kill(signal));
child.on("exit", code => { process.exitCode = code ?? 0; });
