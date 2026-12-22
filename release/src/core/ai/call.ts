import {getDb} from "@/core/database";
import {loadModelSecret} from "@/modules/models/server/secrets";
const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

function getProvider() {
  return process.env.DEEPSEEK_API_KEY ? "deepseek" : "anthropic";
}

export async function callAI(opts: {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  siteId?: string;
}): Promise<string | null> {
  let provider = getProvider();
  let key = provider === "deepseek" ? process.env.DEEPSEEK_API_KEY : process.env.ANTHROPIC_API_KEY;
  let model = provider === "deepseek" ? "deepseek-flash" : "claude-haiku-5-5";
  const temperature = opts.temperature ?? 0.3;
  const maxTokens = opts.maxTokens ?? 4000;

  try {
    if(opts.siteId){const rows=await getDb()`SELECT settings FROM sites WHERE id=${opts.siteId}`;const connection=rows[0]?.settings?.model_connection_id;if(typeof connection==='string'){const saved=await loadModelSecret(opts.siteId,connection);provider=saved.provider;key=saved.key;model=saved.model;}}
    if(!key)return null;
    if (provider === "deepseek") {
      const messages: { role: string; content: string }[] = [];
      if (opts.systemPrompt) {
        messages.push({ role: "system", content: opts.systemPrompt });
      }
      messages.push({ role: "user", content: opts.prompt });

      const res = await fetch(DEEPSEEK_URL, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(45000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
          // These bounded JSON/report tasks need final text, not a default reasoning budget.
          thinking: {type:'disabled'},
        }),
      });

      if (!res.ok) {console.error('Structured model request rejected',{provider,model,status:res.status});return null;}
      const data = await res.json();
      if(data.choices?.[0]?.finish_reason==='length'){console.error('Structured model output truncated',{provider,model});return null;}
      if(!data.choices?.[0]?.message?.content)console.error('Structured model returned no final answer',{provider,model,finish_reason:data.choices?.[0]?.finish_reason||'unknown',reasoning_characters:typeof data.choices?.[0]?.message?.reasoning_content==='string'?data.choices[0].message.reasoning_content.length:0});
      return data.choices?.[0]?.message?.content || null;
    }

    const body: Record<string, unknown> = {
      model,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: opts.prompt }],
    };
    if (opts.systemPrompt) {
      body.system = opts.systemPrompt;
    }

    const res = await fetch(ANTHROPIC_URL, {
      method: "POST",
      redirect: "error",
        signal: AbortSignal.timeout(45000),
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) return null;
    const data = await res.json();
    if(data.stop_reason==='max_tokens')return null;
    return data.content?.[0]?.text || null;
  } catch (error) {
    console.error("AI request failed", { name: error instanceof Error ? error.name : "unknown" });
    return null;
  }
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
