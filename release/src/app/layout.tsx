import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";
import { GeistSans } from "geist/font/sans";
import { cn } from "@/lib/utils";
import { designVariables } from "@/design-system/tokens";
import { pageMetadata } from "@/modules/seo/metadata";
import { getAppOrigin } from "@/core/config/app";
import { PublicAnalytics } from "@/surfaces/website/public-analytics";
import { brandAssetUrl, resolveBrandAsset } from "@/shared/brand-asset";


export const metadata: Metadata = {
  ...pageMetadata({ title: "AI customer service for brand websites" }),
  metadataBase: new URL(getAppOrigin()),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={cn("dark font-sans", GeistSans.variable)} style={designVariables}>
      <head>
        <link rel="icon" href={brandAssetUrl(resolveBrandAsset("website.mark"))} type="image/png" />
      </head>
      <body className="antialiased">
        <Providers>{children}</Providers>
        <PublicAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} origin={getAppOrigin()} />
      </body>
    </html>
  );
}
