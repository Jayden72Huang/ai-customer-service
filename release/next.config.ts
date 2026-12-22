import type { NextConfig } from "next";

const publicHost = "getaicustomerservice.com";
const legacyHost = "ai-customer-service-neon.vercel.app";
const marketingPaths = ["/", "/how-it-works", "/start", "/agent-setup", "/customer-service-chatbot", "/quote-request-form", "/pricing", "/demo", "/setup", "/terms", "/privacy", "/sitemap.xml"];
const browserAuthPaths = ["/login", "/register", "/dashboard/:path*"];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "www.usefuturestack.com",
        port: "",
        pathname: "/api/widgets/embed-image/v1/featured.svg",
        search: "?preview=top&theme=dark&upvotes=false",
      },
    ],
  },
  turbopack: { root: process.cwd() },
  distDir: process.env.APP_LOCAL_SANDBOX === "true" ? ".next-local-sandbox" : ".next",
  serverExternalPackages: ["@electric-sql/pglite"],
  async redirects() {
    if (process.env.NEXT_PUBLIC_APP_URL !== `https://${publicHost}`) return [];
    const canonicalAuth = process.env.AUTH_URL === `https://${publicHost}`;
    const authSource = canonicalAuth ? legacyHost : publicHost;
    const authDestination = canonicalAuth ? publicHost : legacyHost;

    return [
      ...marketingPaths.map((path) => ({
        source: path,
        has: [{ type: "host" as const, value: legacyHost.replaceAll(".", "\\.") }],
        destination: `https://${publicHost}${path}`,
        permanent: true,
      })),
      // API routes and installed clients keep their existing URLs on both hosts.
      ...browserAuthPaths.map((path) => ({
        source: path,
        has: [{ type: "host" as const, value: authSource.replaceAll(".", "\\.") }],
        destination: `https://${authDestination}${path}`,
        permanent: false,
      })),
    ];
  },
};

export default nextConfig;
