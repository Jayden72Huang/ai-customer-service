import Image from "next/image";
import { cn } from "@/lib/utils";
import { brandIdentity, brandAssetUrl, resolveBrandAsset, type BrandSlot } from "../../../brand-asset/manifest";
export * from "../../../brand-asset/manifest";

export function BrandArtwork({ slot = "website.hero", className, priority = false, sizes = "(max-width: 768px) 100vw, 50vw" }: { slot?: BrandSlot; className?: string; priority?: boolean; sizes?: string }) {
  const asset = resolveBrandAsset(slot);
  return <Image src={brandAssetUrl(asset)} width={asset.width || 1254} height={asset.height || 1254} sizes={sizes} alt="紫色侧脸与逐渐消散的像素残影" className={cn("h-auto w-full object-contain", className)} priority={priority} />;
}

export function BrandIdentity({ compact = false, className, slot = "console.identity" }: { compact?: boolean; className?: string; slot?: BrandSlot }) {
  return <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
    <BrandArtwork slot={slot} sizes="40px" className="size-10 shrink-0 rounded-lg" />
    {!compact && <span className="min-w-0"><span className="block truncate text-base font-semibold tracking-tight">{brandIdentity.name}</span><span className="block text-[11px] text-muted-foreground">{brandIdentity.descriptor}</span></span>}
  </div>;
}
