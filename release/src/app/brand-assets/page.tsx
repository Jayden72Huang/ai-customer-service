import type { Metadata } from "next";
import { BrandCatalog } from "@/surfaces/catalog/brand-catalog";
export const metadata: Metadata = { title: "共享品牌素材", robots: { index: false, follow: false } };
export default function Page() { return <BrandCatalog />; }
