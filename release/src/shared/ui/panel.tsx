import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
export function Panel({ title, description, actions, children, className, ...props }: Omit<HTMLAttributes<HTMLElement>, "title"> & { title?: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return <section {...props} className={cn("min-w-0 rounded-xl border border-border bg-card", className)}>{(title || description || actions) && <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-4"><div>{title && <h2 className="text-base font-semibold tracking-tight">{title}</h2>}{description && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}</div>{actions}</header>}<div className="p-5">{children}</div></section>;
}
export function PageHeading({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <header className="mb-7 flex flex-wrap items-end justify-between gap-5"><div>{eyebrow && <p className="mb-2 font-mono text-xs tracking-widest text-ring">{eyebrow}</p>}<h1 className="text-[28px] font-semibold tracking-tight text-balance">{title}</h1>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>}</div>{actions}</header>;
}
