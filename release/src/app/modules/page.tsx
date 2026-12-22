import type { Metadata } from "next";
import { ModuleCatalog } from "@/surfaces/catalog/module-catalog";
export const metadata: Metadata = { title: "功能模块目录", robots: { index: false, follow: false } };
export default function Page() { return <ModuleCatalog />; }
