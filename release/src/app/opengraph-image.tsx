import { ImageResponse } from "next/og";
import { publicSiteName } from "@/modules/seo/metadata";
export const alt = "AI customer service for brand websites";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Image() {
  return new ImageResponse(<div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: "100%", height: "100%", padding: 80, background: "#0a0a0f", color: "#fafafa", fontFamily: "sans-serif" }}>
    <div style={{ fontSize: 28, color: "#c084fc", marginBottom: 32 }}>{publicSiteName}</div>
    <div style={{ fontSize: 68, fontWeight: 700 }}>AI customer service</div>
    <div style={{ fontSize: 54, marginTop: 12 }}>for brand websites</div>
    <div style={{ fontSize: 26, color: "#b8b6c7", marginTop: 40 }}>Approved knowledge. Reviewed improvements. Human support.</div>
  </div>, size);
}
