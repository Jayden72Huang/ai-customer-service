import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Circle, Clock3, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
export type StatusTone = "success" | "warning" | "danger" | "neutral";
export function StatusBadge({ tone = "neutral", children }: { tone?: StatusTone; children: ReactNode }) {
  const Icon = ({ success: CheckCircle2, warning: Clock3, danger: AlertCircle, neutral: Circle })[tone];
  return <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-muted px-2 py-1 text-[11px] font-medium", { success: "text-success", warning: "text-warning", danger: "text-destructive", neutral: "text-muted-foreground" }[tone])}><Icon size={12} aria-hidden="true" />{children}</span>;
}
export function InlineFeedback({ children, tone = "neutral", busy = false }: { children: ReactNode; tone?: StatusTone; busy?: boolean }) {
  return <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm leading-6", tone === "danger" ? "border-l-2 border-l-destructive text-destructive" : tone === "warning" ? "border-l-2 border-l-warning text-warning" : tone === "success" ? "border-l-2 border-l-success text-success" : "text-muted-foreground")}>{busy && <Loader2 size={16} className="mt-1 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />}{children}</div>;
}
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10 text-center"><Circle className="size-7 text-muted-foreground" aria-hidden="true" /><h3 className="text-sm font-medium">{title}</h3>{description && <p className="max-w-md text-sm leading-6 text-muted-foreground">{description}</p>}{action}</div>;
}
