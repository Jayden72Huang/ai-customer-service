"use client";

import { SessionProvider } from "next-auth/react";
import { usePathname } from "next/navigation";

export function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Only the authenticated console reads sessions. Public pages and examples do not.
  return pathname === "/dashboard" || pathname.startsWith("/dashboard/") ? <SessionProvider>{children}</SessionProvider> : <>{children}</>;
}
