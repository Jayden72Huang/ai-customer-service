"use client";
import Link from "next/link";
import { Plus } from "lucide-react";
import { SelectField } from "@/shared/ui/field";
import type { SiteData } from "../client/site-context";

export function SiteSwitcher({ sites, selectedId, onChange, loading, locale }: {
  sites: readonly SiteData[]; selectedId: string; onChange: (id: string) => void; loading: boolean; locale: "zh" | "en";
}) {
  const zh = locale === "zh";
  return <div className="space-y-2 border-b border-border px-4 py-4">
    <SelectField label={zh ? "品牌 / 站点" : "Brand / website"} value={selectedId} onChange={event => onChange(event.target.value)} disabled={loading || !sites.length}>
      {!sites.length && <option value="">{loading ? (zh ? "正在读取…" : "Loading…") : (zh ? "尚未添加站点" : "No website yet")}</option>}
      {sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
    </SelectField>
    <Link className="inline-flex items-center gap-1.5 rounded-md py-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" href="/dashboard/onboarding/new"><Plus size={13} aria-hidden="true" />{zh ? "添加站点" : "Add website"}</Link>
  </div>;
}
