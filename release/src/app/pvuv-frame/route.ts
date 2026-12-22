// A same-origin document lets the tracker observe sanitized route changes
// without replacing the URL or history of the user's tab.
export function GET() {
  return new Response("<!doctype html><title>Public page analytics</title>", {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; script-src https://www.pvuv.ai; connect-src https://in.pvuv.ai; frame-ancestors 'self'",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
