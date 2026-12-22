export type ProductSurface = "website" | "console" | "identity" | "widget" | "extension" | "reports";
export type AssetStatus = "selected-direction" | "exploration" | "rejected" | "legacy";

export interface BrandAsset {
  id: string;
  title: string;
  file: string;
  status: AssetStatus;
  surfaces: readonly ProductSurface[];
  note: string;
  width?: number;
  height?: number;
}

// Source paths are relative to brand-asset/. Public paths are generated, never edited separately.
export const brandAssets: readonly BrandAsset[] = [
  { id: "replyn-mind-mark", title: "ReplyN · MIND 图形标记", file: "logos/replyn-mind-mark.png", status: "selected-direction", surfaces: ["website"], width: 384, height: 384, note: "从已选 MIND 作品提取侧脸图形，供官网、小图标及第三方档案复用。" },
  { id: "mind-fine-square", title: "MIND · 细颗粒残影", file: "logos/explorations/replynth-v3-mind-fine-square.png", status: "selected-direction", surfaces: ["website", "console", "identity", "extension", "reports"], width: 1254, height: 1254, note: "用户选定的侧脸方向及 1:1 精修。保留设计稿上的历史工作名 Replynth。" },
  { id: "mind-concept", title: "MIND · 原始提案", file: "logos/explorations/replynth-v2-c-mind.png", status: "exploration", surfaces: ["website", "reports"], width: 1536, height: 1024, note: "已由细颗粒方形版接替，保留设计过程。" },
  { id: "echo-concept", title: "ECHO · 对话残影", file: "logos/explorations/replynth-v2-a-echo.png", status: "exploration", surfaces: ["website"], width: 1536, height: 1024, note: "备选探索，未选作主标记。" },
  { id: "trace-concept", title: "TRACE · 字母残影", file: "logos/explorations/replynth-v2-b-trace.png", status: "exploration", surfaces: ["website"], width: 1536, height: 1024, note: "备选探索，未选作主标记。" },
  { id: "first-loop", title: "首轮 · 循环对话", file: "logos/explorations/replynth-a-loop.png", status: "rejected", surfaces: [], width: 1536, height: 1024, note: "用户否定的首轮，不用于产品界面。" },
  { id: "first-monogram", title: "首轮 · 字母标记", file: "logos/explorations/replynth-b-monogram.png", status: "rejected", surfaces: [], width: 1536, height: 1024, note: "用户否定的首轮，不用于产品界面。" },
  { id: "first-layers", title: "首轮 · 知识叠层", file: "logos/explorations/replynth-c-layers.png", status: "rejected", surfaces: [], width: 1536, height: 1024, note: "用户否定的首轮，不用于产品界面。" },
  { id: "legacy-mark", title: "旧版小尺寸标记", file: "logos/legacy/logo.svg", status: "legacy", surfaces: ["widget"], note: "已有SVG，仅用于尚未迁移的小尺寸入口；不代表新标记已验收。" },
  { id: "legacy-favicon", title: "旧版 favicon", file: "logos/legacy/favicon.svg", status: "legacy", surfaces: [], note: "兼容资源；新小尺寸标记仍需单独验收。" },
];

export const brandIdentity = {
  name: "ReplyN",
  descriptor: "AI Customer Service",
  nameStatus: "confirmed",
  palette: { background: "#0A0A0F", primary: "#7C3AED", accent: "#A855F7", foreground: "#FAFAFA" },
} as const;

export const brandWebsite = {
  officialOrigin: "https://getaicustomerservice.com",
  description: "Self-service AI customer service for ecommerce brands. Create an account and set up your website chat to answer product, shipping and returns questions from approved policies, hand off exceptions, and draft FAQs.",
  previousNames: ["AI Service", "Replynth"],
  paths: {
    home: "/",
    guide: "/customer-service-chatbot",
    workflow: "/how-it-works",
    pricing: "/pricing",
    start: "/start",
    // Compatibility alias for existing brand-profile consumers.
    pilot: "/start",
  },
} as const;

export const brandSlots = {
  "website.hero": "mind-fine-square",
  "website.mark": "replyn-mind-mark",
  "identity.artwork": "mind-fine-square",
  "console.identity": "mind-fine-square",
  "extension.identity": "mind-fine-square",
  "reports.cover": "mind-fine-square",
  "widget.launcher": "legacy-mark",
} as const;
export type BrandSlot = keyof typeof brandSlots;

export function brandAssetUrl(asset: Pick<BrandAsset, "file">): string {
  return `/brand-asset/${asset.file}`;
}

export function resolveBrandAsset(slot: BrandSlot): BrandAsset {
  const asset = brandAssets.find((item) => item.id === brandSlots[slot]);
  if (!asset || asset.status === "rejected") throw new Error(`Invalid brand asset slot: ${slot}`);
  return asset;
}
