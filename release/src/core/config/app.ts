export const DEFAULT_APP_ORIGIN = "https://ai-customer-service-neon.vercel.app";
export const REPLYN_PUBLIC_ORIGIN = "https://getaicustomerservice.com";
export function getAppOrigin(): string {
  const url = new URL(process.env.NEXT_PUBLIC_APP_URL || DEFAULT_APP_ORIGIN);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error("Application URL must use HTTPS");
  return url.origin;
}
