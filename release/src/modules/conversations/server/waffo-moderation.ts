import { createPrivateKey } from "node:crypto";
import { WaffoPancake, type ScanPromptParams } from "@waffo/pancake-ts";
import { getDb } from "@/core/database";
import { redactDraftInput } from "@/modules/operations/contracts";

type Stage = "input" | "output";
type Verdict = { action: "allow" | "block" | "review" | "unavailable"; requestId: string | null };

export function moderationRequired(env = process.env) {
  return env.WAFFO_MODERATION_ENABLED === "true" || env.WAFFO_LIVE_PAYMENTS_APPROVED === "true";
}

export function moderationConfigured(env = process.env) {
  return env.WAFFO_MODERATION_ENABLED === "true" && env.WAFFO_MODERATION_SCHEMA_READY === "true" &&
    /^MER_[a-z0-9]+$/i.test(env.WAFFO_MODERATION_MERCHANT_ID ?? "") && Boolean(env.WAFFO_MODERATION_PRIVATE_KEY);
}

function redactForModeration(text: string) {
  return redactDraftInput(text.normalize("NFKC"))
    .replace(/https?:\/\/[^\s<>"']+/gi, "[link removed]")
    .replace(/\b(?:password|passcode|token|api[ _-]?key)\s*[:=]\s*[^\s,;]+/gi, "[credential removed]");
}

export async function scanWidgetText(
  messageId: string,
  stage: Stage,
  text: string,
  locale: string | undefined,
  signal: AbortSignal,
): Promise<Verdict["action"]> {
  if (!moderationConfigured()) throw new Error("Waffo moderation is not configured");
  let verdict: Verdict = { action: "unavailable", requestId: null };
  const prompt = redactForModeration(text).trim();
  if (prompt && prompt.length <= 10000) {
    try {
      const key = createPrivateKey(process.env.WAFFO_MODERATION_PRIVATE_KEY!.replace(/\\n/g, "\n"));
      if (key.asymmetricKeyType !== "rsa") throw new Error("Waffo moderation requires RSA");
      const client = new WaffoPancake({
        merchantId: process.env.WAFFO_MODERATION_MERCHANT_ID!,
        privateKey: key.export({ type: "pkcs8", format: "pem" }).toString(),
        fetch: (url, init) => fetch(url, {
          ...init,
          redirect: "error",
          signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
        }),
      });
      const language = locale?.toLowerCase().split(/[-_]/)[0];
      const params: ScanPromptParams = { prompt };
      if (language === "en" || language === "zh" || language === "ja") params.locale = language;
      const result = await client.contentSafety.scanPrompt(params);
      if (["allow", "block", "review"].includes(result.action) &&
        typeof result.requestId === "string" && result.requestId.length > 0 && result.requestId.length <= 160) {
        verdict = { action: result.action, requestId: result.requestId };
      }
    } catch {
      // The caller keeps the answer private if the provider is unavailable.
    }
  }

  const sql = getDb();
  if (stage === "input") {
    await sql`INSERT INTO widget_ai_moderation (message_id,input_action,input_request_id)
      VALUES (${messageId},${verdict.action},${verdict.requestId})`;
  } else {
    const [record] = await sql`UPDATE widget_ai_moderation
      SET output_action=${verdict.action},output_request_id=${verdict.requestId}
      WHERE message_id=${messageId} AND input_action='allow' AND output_action IS NULL
      RETURNING message_id`;
    if (!record) throw new Error("Missing moderation input or duplicated output");
  }
  return verdict.action;
}

export async function moderatedHistory(conversationId: string, messageId: string) {
  return getDb()`SELECT role, content FROM (
    SELECT m.id,m.role,m.content,m.created_at FROM messages m
    JOIN messages current_message ON current_message.id=${messageId}
      AND current_message.conversation_id=m.conversation_id
    WHERE m.conversation_id=${conversationId}
      AND (m.created_at,m.id)<=(current_message.created_at,current_message.id)
      AND EXISTS (
        SELECT 1 FROM widget_ai_moderation audit
        WHERE (audit.message_id=m.id AND audit.input_action='allow')
          OR (audit.answer_message_id=m.id AND audit.output_action='allow')
      )
    ORDER BY m.created_at DESC,m.id DESC LIMIT 20
  ) recent ORDER BY created_at,id`;
}
