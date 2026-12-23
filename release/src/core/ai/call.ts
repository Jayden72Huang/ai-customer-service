import {getDb} from "@/core/database";
import {isUuid} from "@/shared/security/identifiers";
import {tenantAnswer, modelFailure, TenantModelError} from "./tenant-model";

export async function callAI(opts: {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  siteId: string;
}): Promise<string> {
  try {
    if (!isUuid(opts.siteId)) throw new TenantModelError("missing");
    const rows = await getDb()`SELECT settings FROM sites WHERE id=${opts.siteId}`;
    const settings = rows[0]?.settings;
    return await tenantAnswer({
      siteId:opts.siteId, provider:settings?.ai_provider, connectionId:settings?.model_connection_id,
    }, {
      system:opts.systemPrompt, messages:[{role:"user",content:opts.prompt}],
      temperature:opts.temperature ?? 0.3, maxOutputTokens:opts.maxTokens ?? 4000,
      abortSignal:AbortSignal.timeout(45000),
    });
  } catch (error) { throw modelFailure(error); }
}

export function extractJSON<T>(raw: string): T | null {
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    return JSON.parse(match[0]) as T;
  } catch {
    return null;
  }
}

export function extractJSONArray<T>(raw: string): T[] | null {
  try {
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return null;
    return JSON.parse(match[0]) as T[];
  } catch {
    return null;
  }
}
