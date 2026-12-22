"use client";
import { useState } from "react";
import { KeyRound, Eye, EyeOff, Copy, RefreshCw } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";
import { TextField, SelectField } from "@/shared/ui/field";
import { DataTable } from "@/shared/ui/data-table";
import { InlineFeedback, StatusBadge } from "@/shared/ui/feedback";
import { integrationScopes, type CredentialList, type IntegrationScope } from "../contracts";

export interface CredentialForm { name: string; durationDays: number; scopes: IntegrationScope[] }
export interface CredentialsViewProps {
  locale: "zh" | "en"; form: CredentialForm; onForm: (value: CredentialForm) => void;
  list: CredentialList | null; loading: boolean; busy: boolean; error?: string; listError?: string;
  feedback?: string; secret: string | null; origin: string;
  onCreate: () => void; onRevoke: (id: string) => void; onRefresh: (page?: number) => void;
  onCopy: () => void; onDismissSecret: () => void;
}
export function CredentialsView(props: CredentialsViewProps) {
  const { locale, form, onForm, list, loading, busy, error, listError, feedback, secret, origin } = props;
  const zh = locale === "zh"; const [revealed, setRevealed] = useState(false);
  const scopeLabels: Record<IntegrationScope, string> = zh ? { "sites:read": "读取本站信息", "reports:read": "读取与导出报表", "reports:create": "创建报表快照", "knowledge:read":"读取本站知识与评测", "knowledge:propose":"提交待审知识修订", "knowledge:test":"调用模型测试回答（可能产生用量）" } : { "sites:read": "Read this website", "reports:read": "Read and export reports", "reports:create": "Create report snapshots", "knowledge:read":"Read website knowledge and tests", "knowledge:propose":"Propose knowledge changes", "knowledge:test":"Test model answers (may incur usage)" };
  const date = (value: string) => new Date(value).toLocaleString(zh ? "zh-CN" : "en-US", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC";
  return <Panel title={<span className="flex items-center gap-2"><KeyRound size={17} aria-hidden="true" />{zh ? "API 与插件连接" : "API and extension connections"}</span>} description={zh ? "为当前站点单独创建连接凭证，供 Chrome 管理插件、MCP 和品牌自己的 Agent 使用。" : "Create a credential for this website to connect the Chrome extension, MCP or your own agent."}>
    <div className="grid gap-5">
      <p className="text-sm leading-6 text-muted-foreground">{zh ? "凭证只授权本站及所选权限；当前支持运营报表。完整凭证仅显示一次，请勿填入网页嵌入代码或分享给访客。模型 API Key 由独立配置管理。" : "A credential authorizes only this website and the selected permissions. Operations reports are supported now. The full value is shown once; keep it out of embed code and visitor pages. Model API keys are configured separately."}</p>
      <TextField label={zh ? "服务地址" : "Service origin"} value={origin} readOnly hint={zh ? "在插件中填入此地址。浏览器登录与集成凭证分别认证。" : "Use this origin in the extension. Browser sign-in and integration credentials are authenticated separately."} />
      {secret && <div className="grid gap-3 rounded-xl border border-ring/50 bg-primary/5 p-4">
        <InlineFeedback tone="warning">{zh ? "完整凭证仅本次可见。离开页面后无法找回；若未保存，请撤销后重新创建。" : "This is the only time the full credential is shown. If you lose it, revoke it and create a new one."}</InlineFeedback>
        <TextField label={zh ? "新建的集成凭证" : "New integration credential"} type={revealed ? "text" : "password"} value={secret} readOnly autoComplete="off" spellCheck={false} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setRevealed(!revealed)}>{revealed ? <EyeOff size={16} /> : <Eye size={16} />}{zh ? (revealed ? "隐藏" : "显示") : (revealed ? "Hide" : "Reveal")}</Button>
          <Button variant="outline" onClick={props.onCopy}><Copy size={16} />{zh ? "复制凭证" : "Copy credential"}</Button>
          <Button variant="ghost" onClick={() => { setRevealed(false); props.onDismissSecret(); }}>{zh ? "已保存，关闭显示" : "Saved; dismiss"}</Button>
        </div>
      </div>}
      <form className="grid gap-4" onSubmit={event => { event.preventDefault(); setRevealed(false); props.onCreate(); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={zh ? "连接名称" : "Connection name"} placeholder={zh ? "例如：品牌运营插件" : "e.g. Brand operations extension"} value={form.name} onChange={e => onForm({ ...form, name: e.target.value })} required maxLength={80} disabled={busy || !!secret} autoComplete="off" />
          <SelectField label={zh ? "有效期" : "Expires after"} value={form.durationDays} onChange={e => onForm({ ...form, durationDays: Number(e.target.value) })} disabled={busy || !!secret}>{[1, 7, 30, 90].map(days => <option key={days} value={days}>{days}{zh ? " 天" : " days"}</option>)}</SelectField>
        </div>
        <fieldset disabled={busy || !!secret} className="grid gap-2"><legend className="mb-2 text-sm font-medium">{zh ? "授权范围" : "Permissions"}</legend>{integrationScopes.map(scope => <label key={scope} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.scopes.includes(scope)} className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-ring" onChange={e => onForm({ ...form, scopes: e.target.checked ? [...form.scopes, scope] : form.scopes.filter(item => item !== scope) })} />{scopeLabels[scope]}<code className="ml-auto text-[11px] text-muted-foreground">{scope}</code></label>)}</fieldset>
        <div><Button type="submit" disabled={busy || !!secret || !form.name.trim() || !form.scopes.length}>{busy ? (zh ? "处理中…" : "Working…") : (zh ? "创建本站凭证" : "Create website credential")}</Button></div>
      </form>
      {error && <InlineFeedback tone="danger">{error}</InlineFeedback>}
      {feedback && <InlineFeedback tone="success">{feedback}</InlineFeedback>}
      <div className="flex items-center justify-between gap-3 border-t border-border pt-4"><h3 className="text-sm font-medium">{zh ? "连接记录" : "Credentials"}</h3><Button variant="ghost" onClick={() => props.onRefresh()} disabled={busy || loading}><RefreshCw size={14} />{zh ? "刷新" : "Refresh"}</Button></div>
      <DataTable rows={list?.credentials || []} rowKey={row => row.id} caption={zh ? "本站集成凭证记录" : "Website integration credentials"} loading={loading} error={listError} emptyTitle={zh ? "本站尚无连接凭证" : "No credentials for this website"} pagination={list?.pagination && { ...list.pagination, onChange: props.onRefresh }} columns={[
        { id: "name", title: zh ? "名称 / 尾号" : "Name / hint", render: row => <div><p className="font-medium break-all">{row.name}</p><code className="text-xs text-muted-foreground">••••{row.hint}</code></div> },
        { id: "scope", title: zh ? "权限" : "Permissions", render: row => <div className="grid gap-1 text-xs">{row.scopes.map(scope => <span key={scope}>{scopeLabels[scope]}</span>)}</div> },
        { id: "expiry", title: zh ? "到期时间" : "Expiry", render: row => <div className="grid gap-1 text-xs"><span>{date(row.expiresAt)}</span><span className="text-muted-foreground">{row.lastUsedAt ? (zh ? "最近使用：" : "Last used: ") + date(row.lastUsedAt) : (zh ? "尚未使用" : "Not used yet")}</span></div> },
        { id: "state", title: zh ? "状态" : "State", render: row => <StatusBadge tone={row.state === "active" ? "success" : "neutral"}>{({ active: zh ? "有效" : "Active", expired: zh ? "已到期" : "Expired", revoked: zh ? "已撤销" : "Revoked" })[row.state]}</StatusBadge> },
        { id: "action", title: zh ? "操作" : "Actions", render: row => <Button variant="destructive" disabled={busy || row.state === "revoked"} onClick={() => props.onRevoke(row.id)}>{zh ? "撤销" : "Revoke"}</Button> },
      ]} />
      <details className="rounded-lg border border-border p-3 text-xs leading-6 text-muted-foreground"><summary className="cursor-pointer font-medium text-foreground">{zh ? "MCP / API 接入说明" : "MCP / API setup"}</summary><p className="mt-2">{zh ? "MCP 适配器：clients/mcp；通过受保护的环境配置传入 AICS_API_ORIGIN 和 AICS_INTEGRATION_TOKEN。凭证过期或撤销后，重新连接。" : "MCP adapter: clients/mcp. Set AICS_API_ORIGIN and AICS_INTEGRATION_TOKEN through protected environment configuration. Reconnect after expiry or revocation."}</p><p>GET /api/v1/me · GET /api/v1/sites · POST /api/v1/reports/snapshots</p><p>{zh ? "管理凭证需要网页登录；API 不能创建新凭证。报告保留数据来源与未采集指标，不将未采集展示为零。" : "Credential management requires browser sign-in; the API cannot mint credentials. Reports retain source coverage and distinguish unmeasured values from zero."}</p></details>
    </div>
  </Panel>;
}
