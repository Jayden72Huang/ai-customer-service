"use client";

import { ArrowUpRight, CreditCard, RefreshCw } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { PageHeading, Panel } from "@/shared/ui/panel";
import { InlineFeedback, StatusBadge } from "@/shared/ui/feedback";
import { DataTable } from "@/shared/ui/data-table";
import { brandPilot } from "@/surfaces/website/brand-pilot";
import { billingDestination, blocksNewCheckout, canStartPlan, formatBillingAmount, type BillingSummary } from "../presentation";

export function BillingView({ summary, locale, loading, busy, error, notice, onRefresh, onCheckout, onPortal }: {
  summary: BillingSummary | null; locale: "zh" | "en"; loading: boolean; busy: boolean; error?: string;
  notice?: "returned" | "cancelled" | null;
  onRefresh: () => void; onCheckout: (planId: string, requestId?: string) => void; onPortal: (orderId: string) => void;
}) {
  const zh = locale === "zh";
  const text = (cn: string, en: string) => zh ? cn : en;
  const date = (value: string | null) => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleDateString(zh ? "zh-CN" : "en-US") : "—";
  const stateLabel = { created: text("等待付款确认", "Awaiting payment"), active: text("服务已开通", "Active"), suspended: text("需要处理", "Needs attention"), ended: text("已结束", "Ended") };
  return <div className="mx-auto max-w-6xl space-y-6">
    <PageHeading title={text("套餐与账单", "Plans & billing")} description={text("查看服务价格、付款状态和订单记录。", "Review service pricing, payment status and order history.")} actions={<Button variant="outline" disabled={loading || busy} onClick={onRefresh}><RefreshCw size={14} />{text("刷新状态", "Refresh")}</Button>} />
    {error && <InlineFeedback tone="danger">{error}</InlineFeedback>}
    {notice === "returned" && <InlineFeedback>{text("已从结账页返回。服务状态以付款确认结果为准；如仍在等待，请稍后刷新。", "You returned from checkout. Service access depends on payment confirmation. Refresh shortly if it is still pending.")}</InlineFeedback>}
    {notice === "cancelled" && <InlineFeedback>{text("已返回账单页。你可以在下方继续处理未完成的订单。", "You returned to billing. You can continue an unfinished order below.")}</InlineFeedback>}
    {summary && !summary.configured && <InlineFeedback>{text("线上付款暂未开放。你可以继续配置自己的工作区。", "Online payment is currently unavailable. You can continue setting up your workspace.")}</InlineFeedback>}
    {summary?.configured && summary.mode === "test" && <InlineFeedback tone="warning">{text("当前为支付测试环境，订单用于测试，不代表正式购买或服务交付。", "Test payments are enabled. Test orders do not represent a live purchase or service delivery.")}</InlineFeedback>}
    <Panel title={text("品牌客服服务", "Brand customer service")} description={text("围绕品牌知识、真实咨询和持续改进确认交付范围。", "Agree on the scope of brand knowledge, customer conversations and ongoing improvement.")}>
      {loading && !summary ? <InlineFeedback busy>{text("正在读取套餐…", "Loading plans…")}</InlineFeedback> : summary?.plans.map(plan => {
        const pilot = plan.id === brandPilot.id;
        const canCheckout = canStartPlan(summary, plan.id);
        const hasOpenOrder = summary.orders.some(order => order.plan_id === plan.id && blocksNewCheckout(order));
        return <div key={plan.id} className="flex flex-wrap items-start justify-between gap-6">
        <div className="max-w-xl space-y-3"><h3 className="font-medium">{pilot ? brandPilot.name : zh ? plan.name : "Brand support · Monthly"}</h3><p className="text-sm leading-6 text-muted-foreground">{pilot ? text("一次购买 30 天，到期后可主动购买下一期。", plan.description) : zh ? plan.description : "Brand knowledge, customer support operations and ongoing improvement. Confirm your pilot scope before subscribing."}</p><ul className="space-y-2 text-sm text-muted-foreground"><li>{pilot ? text("一个品牌站点，首次配置最多 20 条已确认的常见问题", "One brand website and setup for up to 20 approved FAQs") : text("品牌资料与知识维护", "Brand information and knowledge maintenance")}</li><li>{pilot ? text("每期最多 300 条挂件 AI 回复", "Up to 300 AI widget replies per term") : text("客服问题复盘与改进建议", "Conversation review and improvement proposals")}</li><li>{pilot ? text("一位人工接管联系人和一次试点用量回顾", "One handoff contact and a pilot usage review") : text("内容机会审核与运营复盘", "Content opportunity review and operational reporting")}</li></ul><p className="text-xs leading-5 text-muted-foreground">{pilot ? text("无自动续费。付款后 7 个自然日内可通过条款所列邮箱申请全额退款。", "No automatic renewal. Request a full refund within 7 calendar days using the email in the Terms.") : text("模型用量、站点数量和接入工作以服务约定为准。", "Model usage, site count and integration work follow your service agreement.")}</p></div>
        <div className="space-y-3 text-left sm:text-right"><p className="text-2xl font-semibold tabular-nums">{plan.amount !== undefined && plan.currency ? formatBillingAmount(plan.amount, plan.currency, locale) : text("待确认报价", "Quote pending")}<span className="ml-1 text-xs font-normal text-muted-foreground">{plan.amount !== undefined ? (pilot ? text("/ 30 天", "/ 30 days") : text("/ 月", "/ month")) : ""}</span></p><Button disabled={busy || loading || !canCheckout} onClick={() => onCheckout(plan.id)}><CreditCard size={14} />{busy ? text("正在处理…", "Processing…") : canCheckout ? text("前往结账", "Continue to checkout") : hasOpenOrder ? text("请管理现有订单", "Manage existing order") : pilot && summary.configured ? text("待确认试点资格", "Pilot approval required") : text("暂未开放付款", "Payment unavailable")}</Button></div>
      </div>;
      })}
      {!loading && !summary && <p className="text-sm text-muted-foreground">{text("未能读取套餐，请刷新重试。", "Plans could not be loaded. Refresh to try again.")}</p>}
    </Panel>
    <Panel title={text("订阅与订单", "Subscriptions & orders")} description={text("付款确认后更新状态；订阅管理可查看账单、付款方式和取消设置。", "Status updates after payment confirmation. Manage invoices, payment methods and cancellation in the billing portal.")}>
      {summary && !summary.configured && !summary.orders.length ? <p className="py-4 text-sm text-muted-foreground">{text("账单服务尚未连接，暂时无法读取订单。", "Order history is unavailable until billing is connected.")}</p> : !loading && !summary ? <p className="text-sm text-muted-foreground">{text("订单状态未知，请刷新重试。", "Order status is unknown. Refresh to try again.")}</p> : <DataTable caption={text("当前账号的订阅与订单", "Subscriptions and orders for this account")} loading={loading && !summary} rows={summary?.orders || []} rowKey={row => row.id} emptyTitle={text("暂无订单", "No orders yet")} columns={[
        { id: "created", title: text("创建日期", "Created"), className: "whitespace-nowrap tabular-nums", render: row => date(row.created_at) },
        { id: "amount", title: text("金额", "Amount"), className: "whitespace-nowrap tabular-nums", render: row => formatBillingAmount(row.amount, row.currency, locale) },
        { id: "state", title: text("状态", "Status"), render: row => <StatusBadge tone={row.risk_hold || row.state === "suspended" ? "danger" : row.state === "active" && !!row.valid_until && new Date(row.valid_until).getTime() > Date.now() ? "success" : row.state === "created" ? "warning" : "neutral"}>{row.risk_hold ? (row.plan_id === brandPilot.id && row.state === "ended" ? text("已退款", "Refunded") : text("待人工核查", "Under review")) : row.state === "active" && (!row.valid_until || !(new Date(row.valid_until).getTime() > Date.now())) ? (row.plan_id === brandPilot.id ? text("已到期", "Expired") : text("等待续费确认", "Renewal pending")) : stateLabel[row.state]}</StatusBadge> },
        { id: "period", title: text("本期截止", "Period end"), render: row => <span className="text-xs tabular-nums">{date(row.valid_until)}{row.cancel_at_period_end && <span className="mt-1 block text-muted-foreground">{text("到期后不续订", "Cancels at period end")}</span>}</span> },
        { id: "actions", title: text("管理", "Manage"), render: row => <div className="flex gap-2">{row.state === "created" && !row.portal_available && (billingDestination(row.checkout_url, "checkout") ? <a className="inline-flex items-center gap-1 text-xs text-ring underline-offset-4 hover:underline" href={billingDestination(row.checkout_url, "checkout")!}>{text("继续结账", "Continue checkout")}<ArrowUpRight size={12} /></a> : <Button variant="outline" size="sm" disabled={busy || (row.plan_id === brandPilot.id && !summary?.plans.some(plan => plan.id === brandPilot.id && plan.available))} onClick={() => onCheckout(row.plan_id, row.request_id)}>{text("重试结账", "Retry checkout")}</Button>)}{row.portal_available && <Button size="sm" variant="outline" disabled={busy} onClick={() => onPortal(row.id)}>{text("管理订阅", "Manage billing")}<ArrowUpRight size={12} /></Button>}{row.state === "ended" && !row.portal_available && <span className="text-muted-foreground">—</span>}</div> },
      ]} />}
    </Panel>
  </div>;
}
