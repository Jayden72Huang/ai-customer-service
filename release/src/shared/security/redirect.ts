/** Only application-relative destinations; reject encoded redirects and auth loops. */
export function safeReturnPath(input: unknown, fallback = "/dashboard", origin?: string): string {
  if (typeof input !== "string" || input.length > 2048 || /[\\\u0000-\u001f\u007f]/.test(input)) return fallback;
  const base = origin ?? "https://application.invalid";
  try {
    if (!(input.startsWith("/") && !input.startsWith("//")) && !(origin && /^https?:\/\//i.test(input))) return fallback;
    const url = new URL(input, base);
    if (url.origin !== new URL(base).origin || url.username || url.password) return fallback;
    let path = url.pathname;
    for (let i = 0; path.includes("%") && i < 4; i++) path = decodeURIComponent(path);
    if (path.includes("%") || path.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(path)) return fallback;
    const normalizedPath = new URL(path, base).pathname;
    if (/^\/(login|register|api)(\/|$)/i.test(normalizedPath)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}
