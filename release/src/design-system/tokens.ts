import type { CSSProperties } from "react";

export const designSystem = {
  version: "0.1",
  status: "Brand confirmed; component parameters proposed",
  colors: {
    background: "#0a0a0f", surface: "#12121a", elevated: "#191923",
    foreground: "#fafafa", secondary: "#b8b6c7", muted: "#9290a4",
    border: "#343241", brand: "#a855f7", primary: "#7c3aed", primaryHover: "#6d28d9",
    focus: "#c084fc", success: "#4ade80", warning: "#fbbf24", danger: "#f87171",
  },
  radius: { control: 8, panel: 12 },
  density: { compact: { control: 32, row: 40 }, comfortable: { control: 40, row: 48 } },
  typography: { body: 14, caption: 12, section: 20, title: 28 },
  spacing: [4, 8, 12, 16, 24, 32, 48],
} as const;

export const designVariables = {
  "--background": designSystem.colors.background, "--foreground": designSystem.colors.foreground,
  "--card": designSystem.colors.surface, "--card-foreground": designSystem.colors.foreground,
  "--primary": designSystem.colors.primary, "--primary-foreground": "#ffffff",
  "--muted": designSystem.colors.elevated, "--muted-foreground": designSystem.colors.muted,
  "--secondary": designSystem.colors.elevated, "--secondary-foreground": designSystem.colors.foreground,
  "--border": designSystem.colors.border, "--ring": designSystem.colors.focus,
  "--input": designSystem.colors.border,
  "--success": designSystem.colors.success, "--warning": designSystem.colors.warning,
  "--destructive": designSystem.colors.danger,
  "--ds-secondary": designSystem.colors.secondary, "--ds-brand": designSystem.colors.brand,
  "--ds-success": designSystem.colors.success, "--ds-warning": designSystem.colors.warning,
  "--ds-danger": designSystem.colors.danger,
  "--ds-radius": `${designSystem.radius.control}px`, "--ds-panel-radius": `${designSystem.radius.panel}px`,
} as CSSProperties;
