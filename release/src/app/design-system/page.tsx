import type { Metadata } from "next";
import DesignHandbook from "@/design-system/handbook";
export const metadata: Metadata = {
  title: "设计规范 v0.1 | AI Service",
  robots: { index: false, follow: false },
};
export default function DesignSystemPage() { return <DesignHandbook />; }
