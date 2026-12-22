import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import { getDb } from "@/core/database";
import { authenticateCredentials } from "@/modules/identity/server/credentials";
import { safeReturnPath } from "@/shared/security/redirect";

async function verifiedGitHubEmail(accessToken: string, email?: string | null) {
  const response = await fetch("https://api.github.com/user/emails", {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.github+json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const addresses: { email: string; primary: boolean; verified: boolean }[] = await response.json();
  const requested = email?.trim().toLowerCase();
  return addresses.find(address => address.verified && (requested
    ? address.email.toLowerCase() === requested : address.primary))?.email.toLowerCase() ?? null;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  providers: [
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    }),
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        return authenticateCredentials(credentials);
      },
    }),
  ],
  callbacks: {
    redirect({ url, baseUrl }) {
      return new URL(safeReturnPath(url, "/dashboard", baseUrl), baseUrl).href;
    },
    authorized({ auth: session, request }) {
      const isLoggedIn = !!session?.user;
      const isProtected = request.nextUrl.pathname.startsWith("/dashboard");
      if (isProtected && !isLoggedIn) {
        const target = new URL("/login", process.env.AUTH_URL || request.nextUrl.origin);
        target.searchParams.set("callbackUrl", safeReturnPath(request.nextUrl.pathname + request.nextUrl.search));
        return Response.redirect(target, 307);
      }
      return true;
    },
    async signIn({ user, account }) {
      // For OAuth providers, auto-create user in DB if not exists
      if (account?.provider === "github") {
        const email = account.access_token && await verifiedGitHubEmail(account.access_token, user.email);
        if (!email) return false;
        const sql = getDb();
        let rows = await sql`SELECT id, email, membership FROM users WHERE lower(email) = ${email} LIMIT 2`;
        if (!rows.length) {
          await sql`
            INSERT INTO users (email, password_hash, name)
            VALUES (${email}, ${"oauth-no-password"}, ${user.name || email.split("@")[0]})
            ON CONFLICT (email) DO NOTHING
          `;
          rows = await sql`SELECT id, email, membership FROM users WHERE lower(email) = ${email} LIMIT 2`;
        }
        if (rows.length !== 1) return false;
        user.id = rows[0].id as string;
        user.email = rows[0].email as string;
        (user as Record<string, unknown>).membership = rows[0].membership || "free";
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.membership = (user as Record<string, unknown>).membership || "free";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id as string;
        (session.user as unknown as Record<string, unknown>).membership = token.membership || "free";
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
});
