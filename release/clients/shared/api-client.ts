import type {KnowledgeApi,WorkspaceState,KnowledgeVersion,EvaluationView,KnowledgePreview} from "../../src/modules/knowledge/versions/client-contracts";
import { integrationScopes, type ConnectedSite, type IntegrationScope } from "../../src/modules/integrations/contracts";
import type { ReportSnapshot } from "../../src/modules/reports/contracts";
import { isUuid } from "../../src/shared/security/identifiers";
import type {DigestPage,DigestPeriod} from '../../src/modules/operations/contracts';

export class IntegrationClientError extends Error {
  readonly status: number;
  constructor(message: string, status = 503) { super(message); this.name = "IntegrationClientError"; this.status = status; }
}
export function integrationOrigin(value: string): string {
  try {
    const url = new URL(value.trim());
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") throw new Error();
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) throw new Error();
    return url.origin;
  } catch { throw new IntegrationClientError("Use an HTTPS service origin, or a loopback origin for local development.", 400); }
}
export interface ConnectionInfo { credentialId: string; siteId: string; scopes: IntegrationScope[]; expiresAt: string }
export interface ReportExport { snapshotId: string; checksum: string; filename: string; mimeType: string; content: string }

/** Shared by the browser extension and stdio MCP. Never follows redirects with credentials. */
export class IntegrationApiClient {
  readonly origin: string;
  #secret: string; #fetcher: typeof fetch; #timeoutMs: number; #modelTimeoutMs:number;
  constructor(origin: string, secret: string, options: { fetcher?: typeof fetch; timeoutMs?: number; modelTimeoutMs?:number } = {}) {
    this.origin = integrationOrigin(origin);
    if (!/^aics_pat_[0-9a-f-]{36}_[A-Za-z0-9_-]{43}$/.test(secret)) throw new IntegrationClientError("Use an integration credential, not a model key or public widget identifier.", 400);
    this.#secret = secret; this.#fetcher = options.fetcher || globalThis.fetch.bind(globalThis); this.#timeoutMs = options.timeoutMs || 15000; this.#modelTimeoutMs=options.modelTimeoutMs||60000;
  }
  async #request(path: string, init: RequestInit = {},timeoutMs=this.#timeoutMs): Promise<{ text: string; headers: Headers }> {
    if (!path.startsWith("/api/v1/") || path.startsWith("//") || new URL(path, this.origin).origin !== this.origin) throw new IntegrationClientError("Invalid service endpoint", 400);
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeoutMs);
    const abort = () => controller.abort(); init.signal?.addEventListener("abort", abort, { once: true });
    if (init.signal?.aborted) controller.abort();
    try {
      const response = await this.#fetcher(this.origin + path, { ...init, credentials: "omit", redirect: "error", cache: "no-store", signal: controller.signal, headers: { Authorization: `Bearer ${this.#secret}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...(new Headers(init.headers).has("Idempotency-Key") ? { "Idempotency-Key": new Headers(init.headers).get("Idempotency-Key")! } : {}) } });
      if (Number(response.headers.get("content-length") || 0) > 2 * 1024 * 1024) throw new IntegrationClientError("Service response is too large", 502);
      const chunks: Uint8Array[] = []; let size = 0; const reader = response.body?.getReader();
      if (reader) {
        try { while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 2 * 1024 * 1024) { await reader.cancel(); throw new IntegrationClientError("Service response is too large", 502); } chunks.push(part.value); } }
        finally { reader.releaseLock(); }
      }
      const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
      if (!response.ok) {
        let message = `Service request failed (${response.status}).`;
        try { const value = JSON.parse(text); if (typeof value.error === "string") message = value.error.slice(0, 300); } catch { /* Do not expose HTML or provider diagnostics. */ }
        message = message.split(this.#secret).join("[redacted]").replace(/aics_pat_[A-Za-z0-9_-]+/g, "[redacted]");
        throw new IntegrationClientError(message, response.status);
      }
      return { text, headers: response.headers };
    } catch (error) {
      if (error instanceof IntegrationClientError) throw error;
      throw new IntegrationClientError(controller.signal.aborted ? "Service request was cancelled or timed out." : "Service connection failed. Check the origin, permission and connection.");
    } finally { clearTimeout(timer); init.signal?.removeEventListener("abort", abort); }
  }
  async #json<T>(path: string, init?: RequestInit,timeoutMs?:number): Promise<T> {
    const result = await this.#request(path, init,timeoutMs);
    if (!result.headers.get("content-type")?.includes("application/json")) throw new IntegrationClientError("Service did not return JSON", 502);
    try { return JSON.parse(result.text.replace(/^\uFEFF/, "")) as T; } catch { throw new IntegrationClientError("Service returned invalid JSON", 502); }
  }
  async connection(signal?: AbortSignal) {
    const value = await this.#json<ConnectionInfo>("/api/v1/me", { signal });
    if (!isUuid(value.credentialId) || !isUuid(value.siteId) || !Array.isArray(value.scopes) || !value.scopes.length || !value.scopes.every(scope => integrationScopes.includes(scope)) || !Number.isFinite(Date.parse(value.expiresAt))) throw new IntegrationClientError("Invalid connection response", 502);
    return value;
  }
  async listSites(signal?: AbortSignal) {
    const value = await this.#json<{ sites: ConnectedSite[] }>("/api/v1/sites", { signal });
    if (!Array.isArray(value.sites) || value.sites.length !== 1 || !isUuid(value.sites[0].id) || typeof value.sites[0].name !== "string" || (value.sites[0].domain !== null && typeof value.sites[0].domain !== "string")) throw new IntegrationClientError("Invalid website response", 502);
    return value.sites;
  }
  #snapshot(value: ReportSnapshot) {
    if (!value || !isUuid(value.id) || !value.site || !isUuid(value.site.id) || typeof value.site.name !== "string" || !/^[0-9a-f]{64}$/.test(value.checksum) || value.schema_version !== "1.0" || !value.window || value.window.timezone !== "UTC" || !Number.isFinite(Date.parse(value.window.start)) || !Number.isFinite(Date.parse(value.window.end)) || !Number.isFinite(Date.parse(value.data_as_of)) || !value.coverage || value.coverage.status !== "partial" || !Array.isArray(value.metrics) || value.metrics.length > 30 || !Array.isArray(value.categories) || value.categories.length > 50 || !Array.isArray(value.daily) || value.daily.length > 92) throw new IntegrationClientError("Invalid report response", 502);
    if (!value.metrics.every(metric => metric && typeof metric.key === "string" && typeof metric.definition === "string" && metric.label && typeof metric.label.zh === "string" && typeof metric.label.en === "string" && (metric.value === null ? metric.status === "unmeasured" : Number.isSafeInteger(metric.value) && metric.value >= 0 && metric.status === "measured")) || !value.categories.every(row => row && typeof row.category === "string" && Number.isSafeInteger(row.count) && row.count >= 0) || !value.daily.every(row => row && /^\d{4}-\d{2}-\d{2}$/.test(row.day) && Number.isSafeInteger(row.interactions) && Number.isSafeInteger(row.handoff_flags))) throw new IntegrationClientError("Invalid report records", 502);
    return value;
  }
  knowledgeApi():KnowledgeApi {
    const query=(site:string,suffix="")=>`/api/v1/knowledge?site_id=${encodeURIComponent(site)}${suffix}`;
    return {
      state:(site,signal)=>this.#json<WorkspaceState>(query(site),{signal}),
      version:(site,id,signal)=>this.#json<KnowledgeVersion>(query(site,`&version_id=${encodeURIComponent(id)}`),{signal}),
      evaluation:(site,id,signal)=>this.#json<EvaluationView>(query(site,`&evaluation_id=${encodeURIComponent(id)}`),{signal}),
      action:(site,action,input,id,signal)=>this.#json('/api/v1/knowledge',{method:'POST',signal,headers:{'Idempotency-Key':id},body:JSON.stringify({...input,site_id:site,action})}),
      preview:(site,version_id,question,signal)=>this.#json<KnowledgePreview>('/api/v1/knowledge/preview',{method:'POST',signal,body:JSON.stringify({site_id:site,version_id,question})},this.#modelTimeoutMs),
    };
  }
  async createSnapshot(siteId: string, days: number, signal?: AbortSignal) {
    if (!isUuid(siteId) || ![1, 7, 30, 90].includes(days)) throw new IntegrationClientError("Choose a website and supported reporting period", 400);
    return this.#snapshot(await this.#json<ReportSnapshot>("/api/v1/reports/snapshots", { method: "POST", signal, body: JSON.stringify({ site_id: siteId, period_days: days, timezone: "UTC" }) }));
  }
  async getSnapshot(id: string, signal?: AbortSignal) {
    if (!isUuid(id)) throw new IntegrationClientError("Invalid report id", 400);
    return this.#snapshot(await this.#json<ReportSnapshot>(`/api/v1/reports/snapshots/${id}`, { signal }));
  }
  async exportSnapshot(id: string, format: "csv" | "md", locale: "zh" | "en", signal?: AbortSignal): Promise<ReportExport> {
    if (!isUuid(id) || !["csv", "md"].includes(format) || !["zh", "en"].includes(locale)) throw new IntegrationClientError("Invalid report export", 400);
    const result = await this.#request(`/api/v1/reports/snapshots/${id}?format=${format}&locale=${locale}`, { signal });
    const checksum = result.headers.get("x-report-checksum") || ""; const mimeType = format === "csv" ? "text/csv" : "text/markdown";
    if (result.headers.get("x-report-snapshot")?.toLowerCase() !== id.toLowerCase() || !/^[0-9a-f]{64}$/.test(checksum) || !result.headers.get("content-type")?.includes(mimeType)) throw new IntegrationClientError("Export does not match the requested report", 502);
    return { snapshotId: id.toLowerCase(), checksum, filename: `report-${id.toLowerCase()}.${format}`, mimeType, content: result.text };
  }
  async exportSupportDigest(id:string,format:'csv'|'md',signal?:AbortSignal):Promise<ReportExport>{
    if(!isUuid(id)||!['csv','md'].includes(format))throw new IntegrationClientError('Invalid support digest export',400);
    const result=await this.#request(`/api/v1/operations/digests/${id}?format=${format}`,{signal});const checksum=result.headers.get('x-digest-checksum')||'',mimeType=format==='csv'?'text/csv':'text/markdown';
    if(result.headers.get('x-digest-id')?.toLowerCase()!==id.toLowerCase()||!/^[0-9a-f]{64}$/.test(checksum)||!result.headers.get('content-type')?.includes(mimeType))throw new IntegrationClientError('Export does not match the requested digest',502);
    return {snapshotId:id.toLowerCase(),checksum,filename:`support-digest-${id.toLowerCase()}.${format}`,mimeType,content:result.text};
  }
  async listSupportDigests(options:{period?:DigestPeriod;limit?:number;before?:string}={},signal?:AbortSignal):Promise<DigestPage>{
    const period=options.period||'daily',limit=options.limit??10;if(!['daily','weekly'].includes(period)||!Number.isSafeInteger(limit)||limit<1||limit>50||(options.before&&!isUuid(options.before)))throw new IntegrationClientError('Invalid support digest history query',400);
    const params=new URLSearchParams({period,limit:String(limit)});if(options.before)params.set('before',options.before);
    const page=await this.#json<DigestPage>('/api/v1/operations/digests?'+params,{signal});
    if(!page||!isUuid(page.site_id)||page.period!==period||!Array.isArray(page.digests)||page.digests.length>limit||(page.next_cursor!==null&&!isUuid(page.next_cursor)))throw new IntegrationClientError('Invalid support digest history response',502);
    let previous=Infinity;const ids=new Set<string>();
    for(const digest of page.digests){if(!digest||typeof digest!=='object')throw new IntegrationClientError('Invalid support digest history records',502);const end=Date.parse(digest.window_end),start=Date.parse(digest.window_start);if(!isUuid(digest.id)||ids.has(digest.id.toLowerCase())||digest.kind!==(period==='daily'?'daily_digest':'weekly_digest')||!Number.isFinite(end)||!Number.isFinite(start)||start>=end||!Number.isFinite(Date.parse(digest.created_at))||end>previous||!/^[0-9a-f]{64}$/.test(digest.checksum))throw new IntegrationClientError('Invalid support digest history records',502);ids.add(digest.id.toLowerCase());previous=end;}
    if(page.next_cursor!==null&&page.next_cursor!==page.digests.at(-1)?.id)throw new IntegrationClientError('Invalid support digest history cursor',502);
    return page;
  }
  async exportLatestSupportDigest(period:DigestPeriod,format:'csv'|'md',signal?:AbortSignal){
    if(!['csv','md'].includes(format))throw new IntegrationClientError('Invalid support digest export',400);
    const page=await this.listSupportDigests({period,limit:1},signal),latest=page.digests[0];if(!latest)throw new IntegrationClientError(`No existing ${period} support digest. Ask the owner to generate one; this read did not create or send anything.`,404);
    const exported=await this.exportSupportDigest(latest.id,format,signal);if(exported.checksum!==latest.checksum)throw new IntegrationClientError('Support digest checksum changed between discovery and export',502);
    return {...exported,period,selection:'latest_existing' as const,window:{start:latest.window_start,end_exclusive:latest.window_end,timezone:'UTC' as const},createdAt:latest.created_at};
  }
}
