import type { Metadata } from "next";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";
export const metadata: Metadata = {
  title: "Create an account | ReplyN",
  description: "Create a ReplyN account to set up AI customer service for your website.",
  robots: { index: false, follow: true },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PublicSiteShell localeMode="bilingual">{children}</PublicSiteShell>;
}
