"use client";
import type { ReactNode } from "react";
import { Button } from "./button";
import { EmptyState, InlineFeedback } from "./feedback";
export interface TableColumn<T> { id: string; title: string; render: (row: T) => ReactNode; className?: string }
export function DataTable<T>({ rows, columns, rowKey, caption, loading = false, error, emptyTitle = "暂无记录", pagination }: { rows: readonly T[]; columns: readonly TableColumn<T>[]; rowKey: (row: T) => string; caption: string; loading?: boolean; error?: string; emptyTitle?: string; pagination?: { page: number; totalPages: number; onChange: (page: number) => void } }) {
  if (error) return <InlineFeedback tone="danger">{error}</InlineFeedback>;
  if (loading) return <div role="status" aria-label="正在加载表格" className="space-y-3 py-4">{[0, 1, 2].map(i => <div key={i} className="h-10 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />)}</div>;
  if (!rows.length) return <EmptyState title={emptyTitle} />;
  return <div className="min-w-0"><div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><caption className="sr-only">{caption}</caption><thead className="border-b border-border text-xs text-muted-foreground"><tr>{columns.map(c => <th scope="col" key={c.id} className="whitespace-nowrap px-3 py-3 font-medium">{c.title}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={rowKey(row)} className="border-b border-border/60 last:border-0 hover:bg-muted/30">{columns.map(c => <td key={c.id} className={`px-3 py-3 ${c.className || ""}`}>{c.render(row)}</td>)}</tr>)}</tbody></table></div>{pagination && <nav aria-label="表格分页" className="mt-4 flex items-center justify-end gap-3"><Button variant="outline" disabled={pagination.page <= 1} onClick={() => pagination.onChange(pagination.page - 1)}>上一页</Button><span className="font-mono text-xs text-muted-foreground">{pagination.page} / {Math.max(1, pagination.totalPages)}</span><Button variant="outline" disabled={pagination.page >= pagination.totalPages} onClick={() => pagination.onChange(pagination.page + 1)}>下一页</Button></nav>}</div>;
}
