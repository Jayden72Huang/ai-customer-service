import type { Metadata } from "next";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";
export const metadata: Metadata = {
  title: "Sign in | ReplyN",
  description: "Sign in to your ReplyN workspace to manage brand knowledge, conversations and support reports.",
  robots: { index: false, follow: true },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PublicSiteShell localeMode="bilingual">{children}</PublicSiteShell>;
}
