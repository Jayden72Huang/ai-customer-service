import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { generateText, streamText } from "ai";
import { loadModelSecret } from "@/modules/models/server/secrets";
import { ModelConnectionError, supportedModels, type ModelProvider } from "@/modules/models/contracts";
import { isUuid } from "@/shared/security/identifiers";

type Binding = { siteId: string; connectionId?: string | null; provider: ModelProvider; model?: string };
const errorCodes = {
  missing: [503, "The brand must configure its own model connection."],
  mismatch: [503, "The model connection does not match this site or version."],
  auth: [502, "The model provider rejected the brand credential."],
  balance: [402, "The brand model account has insufficient balance."],
  rate: [429, "The model provider rate limit was reached."],
  parameters: [502, "The model provider rejected the request parameters."],
  timeout: [504, "The model request timed out."],
  unavailable: [503, "The brand model could not complete this answer."],
} as const;

export class TenantModelError extends ModelConnectionError {
  constructor(readonly code: keyof typeof errorCodes) {
    super(errorCodes[code][1], errorCodes[code][0]);
  }
}

// Never include upstream bodies, headers or SDK errors in responses or logs.
export function modelFailure(error: unknown): TenantModelError {
  if (error instanceof TenantModelError) return error;
  if (error instanceof ModelConnectionError) return new TenantModelError("missing");
  const e = error as {statusCode?: number; name?: string};
  if (e?.name === "TimeoutError" || e?.name === "AbortError") return new TenantModelError("timeout");
  switch (e?.statusCode) {
    case 401: case 403: return new TenantModelError("auth");
    case 402: return new TenantModelError("balance");
    case 429: return new TenantModelError("rate");
    case 400: case 422: return new TenantModelError("parameters");
    case 408: case 504: return new TenantModelError("timeout");
    default: return new TenantModelError("unavailable");
  }
}

async function tenantModel(binding: Binding) {
  const {siteId, connectionId, provider, model} = binding;
  if (process.env.MODEL_CONNECTIONS_READY !== "true" || !isUuid(siteId) || !isUuid(connectionId)) {
    throw new TenantModelError("missing");
  }
  const saved = await loadModelSecret(siteId, connectionId);
  if (!saved.key.trim() || saved.provider !== provider || (model !== undefined && model !== saved.model)
      || !Object.hasOwn(supportedModels, provider)
      || !(supportedModels[provider] as readonly string[]).includes(saved.model)) {
    throw new TenantModelError("mismatch");
  }
  // Pin both hosts and refuse redirects, including credential-carrying 307/308.
  const endpoint = provider === "deepseek" ? "https://api.deepseek.com/chat/completions" : "https://api.anthropic.com/v1/messages";
  const transport: typeof fetch = async (url, init) => {
    if (String(url) !== endpoint || init?.method !== "POST" || typeof init.body !== "string") {
      throw new TenantModelError("parameters");
    }
    const body = JSON.parse(init.body);
    if (provider === "deepseek") body.thinking = { type: "disabled" };
    const headers = provider === "deepseek"
      ? {"Content-Type":"application/json","Authorization":"Bearer " + saved.key}
      : init.headers;
    const response = await fetch(endpoint, {...init, headers, redirect:"error", cache:"no-store", body: JSON.stringify(body)});
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw modelFailure({statusCode: response.status});
    }
    return response;
  };
  const options = {apiKey: saved.key, fetch: transport};
  return provider === "anthropic"
    ? createAnthropic({...options, baseURL:"https://api.anthropic.com/v1"})(saved.model)
    : createOpenAI({...options, baseURL:"https://api.deepseek.com"}).chat(saved.model);
}

type Prompt = {
  system?: string;
  messages: Array<{role:"user" | "assistant"; content:string}>;
  abortSignal?: AbortSignal;
  maxOutputTokens?: number;
  temperature?: number;
};
async function request(binding:Binding, prompt:Prompt) {
  return {
    model:await tenantModel(binding), ...prompt, maxRetries:0,
    maxOutputTokens:prompt.maxOutputTokens ?? 1024,
    temperature:binding.provider==="deepseek" ? (prompt.temperature ?? 0) : undefined,
  };
}

export async function tenantAnswer(binding: Binding, prompt: Prompt) {
  try {
    const result = await generateText(await request(binding, prompt));
    if (result.finishReason !== "stop" || !result.text.trim()) throw new TenantModelError("unavailable");
    return result.text;
  } catch (error) { throw modelFailure(error); }
}

// Await the first text before committing HTTP 200. A later stream error must skip
// the chat transform's flush, so a partial answer is never recorded as successful.
export async function tenantStream(binding: Binding, prompt: Prompt) {
  try {
    const result = streamText({...await request(binding,prompt), onError: () => {}});
    const reader = result.fullStream.getReader();
    let completed = false;
    async function nextText(): Promise<string | null> {
      for (;;) {
        const part = await reader.read();
        if (part.done) {
          if (!completed) throw new TenantModelError("unavailable");
          return null;
        }
        const event = part.value;
        if (event.type === "error") throw modelFailure(event.error);
        if (event.type === "abort") throw new TenantModelError("timeout");
        if (event.type === "text-delta" && event.text) return event.text;
        if (event.type === "finish") completed = event.finishReason === "stop";
      }
    }
    const first = await nextText();
    if (!first) throw new TenantModelError("unavailable");
    let nonempty = !!first.trim();
    return new ReadableStream<string>({
      start(controller) { controller.enqueue(first); },
      async pull(controller) {
        try {
          const text = await nextText();
          if (text === null) {
            if (!nonempty) throw new TenantModelError("unavailable");
            controller.close();
          } else {
            nonempty ||= !!text.trim();
            controller.enqueue(text);
          }
        } catch (error) { controller.error(modelFailure(error)); }
      },
      cancel: () => reader.cancel(),
    });
  } catch (error) { throw modelFailure(error); }
}
