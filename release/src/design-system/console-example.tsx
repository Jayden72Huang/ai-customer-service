"use client";
import { useState } from "react";
import Link from "next/link";
import { ConsoleFrame } from "@/surfaces/console/console-frame";
import { SiteSwitcher } from "@/modules/sites/components/site-switcher";
import { createT } from "@/modules/sites/client/site-context";
import { BillingView } from "@/modules/billing/components/billing-view";
import type { BillingOrderSummary, BillingSummary } from "@/modules/billing/presentation";
import { InlineFeedback } from "@/shared/ui/feedback";
import { SelectField } from "@/shared/ui/field";

const sites = [{ id: "example-a", name: "示例品牌 · 英文站", domain: "https://example.com", api_key: "example-only", settings: {} }, { id: "example-b", name: "示例品牌 · 帮助中心", domain: "https://help.example.com", api_key: "example-only", settings: {} }];
const states = { unconfigured: "尚未开通", empty: "已连接 / 无订单", pending: "等待付款", active: "已开通 / 到期取消", expired: "等待续费", held: "待核查", loading: "正在加载", failed: "读取失败" } as const;
type ExampleState = keyof typeof states;
export default function ConsoleExample() {
  const [locale, setLocale] = useState<"zh" | "en">("zh");
  const [selected, setSelected] = useState(sites[0].id);
  const [state, setState] = useState<ExampleState>("unconfigured");
  const [notice, setNotice] = useState("");
  const order: BillingOrderSummary = { id: "example-order", request_id: "example-request", plan_id: "brand-support-monthly", state: state === "pending" ? "created" : state === "held" ? "suspended" : "active", amount: 1234, currency: "usd", valid_until: state === "expired" ? "2001-01-01T00:00:00Z" : "2099-01-01T00:00:00Z", cancel_at_period_end: state === "active", risk_hold: state === "held", checkout_url: null, portal_available: state !== "pending", created_at: "2026-11-07T00:00:00Z" };
  const summary: BillingSummary | null = state === "failed" || state === "loading" ? null : { configured: state !== "unconfigured", mode: "test", plans: [{ id: "brand-support-monthly", name: "品牌客服服务 · 演示", description: "仅检查组件状态。此处金额是演示值，不是正式报价。", available: state !== "unconfigured", ...(state !== "unconfigured" ? { amount: 1234, currency: "usd" } : {}) }], orders: ["pending", "active", "expired", "held"].includes(state) ? [order] : [] };
  function demoAction(message: string) { setNotice(`组件演示：${message}。没有创建订单、付款或修改账号。`); }
  return <ConsoleFrame pathname="/dashboard/upgrade" locale={locale} t={createT(locale)} account={{ name: "演示账号", email: "preview@example.com" }} onSignOut={() => demoAction("退出样例")} onLanguageChange={() => setLocale(locale === "zh" ? "en" : "zh")} siteSwitcher={<SiteSwitcher sites={sites} selectedId={selected} onChange={setSelected} loading={false} locale={locale} />}>
    <div className="mx-auto mb-6 max-w-6xl space-y-4"><InlineFeedback>组件与布局演示 · 示例品牌 / 示例订单 / 示例金额。未连接账号、支付或数据库。</InlineFeedback><div className="flex flex-wrap items-end justify-between gap-4"><SelectField label="查看账单组件状态" value={state} onChange={event => { setState(event.target.value as ExampleState); setNotice(""); }} className="w-full sm:w-72">{Object.entries(states).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField><Link className="text-sm text-ring hover:underline" href="/design-system">返回组件规范</Link></div>{notice && <InlineFeedback>{notice}</InlineFeedback>}</div>
    <BillingView summary={summary} locale={locale} loading={state === "loading"} busy={false} error={state === "failed" ? "演示：账单读取失败，请重试。" : undefined} notice={state === "pending" ? "returned" : null} onRefresh={() => { demoAction("刷新样例"); if (state === "failed" || state === "loading") setState("unconfigured"); }} onCheckout={() => demoAction("打开结账样例")} onPortal={() => demoAction("管理订阅样例")} />
  </ConsoleFrame>;
}
