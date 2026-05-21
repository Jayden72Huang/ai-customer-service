import { callAI, extractJSON } from "./ai-call";

export interface QualityScores {
  overall: number;
  relevance: number;
  completeness: number;
  tone: number;
}

export async function scoreWithAI(opts: {
  userMessage: string;
  aiResponse: string;
  chatStyle: string;
}): Promise<QualityScores> {
  const prompt = `You are a quality evaluator for an AI customer service system. Rate the following AI response on a 0-1 scale.

## User Message:
${opts.userMessage.slice(0, 500)}

## AI Response:
${opts.aiResponse.slice(0, 1000)}

## Expected Chat Style: ${opts.chatStyle}

## Rate these dimensions (0.0 to 1.0):
- relevance: Did the response address the user's actual question?
- completeness: Was the answer sufficient without being overly verbose?
- tone: Did the response match the expected "${opts.chatStyle}" style?

Output ONLY valid JSON: {"relevance": 0.0, "completeness": 0.0, "tone": 0.0}`;

  const raw = await callAI({ prompt, temperature: 0.1, maxTokens: 200 });
  if (!raw) return fallbackScores();

  const parsed = extractJSON<{ relevance: number; completeness: number; tone: number }>(raw);
  if (!parsed) return fallbackScores();

  const r = clamp(parsed.relevance);
  const c = clamp(parsed.completeness);
  const t = clamp(parsed.tone);

  return {
    overall: r * 0.4 + c * 0.35 + t * 0.25,
    relevance: r,
    completeness: c,
    tone: t,
  };
}

export function scoreWithHeuristics(opts: {
  conversationTurns: number;
  hadEscalation: boolean;
  hadReask: boolean;
  responseLength: number;
}): QualityScores {
  let score = 0.5;

  // No escalation → good sign
  if (!opts.hadEscalation) score += 0.3;
  else score -= 0.1;

  // No re-ask → answered well
  if (!opts.hadReask) score += 0.15;
  else score -= 0.15;

  // Response length: 50-500 chars is ideal
  if (opts.responseLength >= 50 && opts.responseLength <= 500) score += 0.1;
  else if (opts.responseLength < 20 || opts.responseLength > 2000) score -= 0.1;

  // Fewer turns → efficient resolution
  if (opts.conversationTurns <= 3) score += 0.1;
  else if (opts.conversationTurns > 8) score -= 0.1;

  const overall = clamp(score);

  return {
    overall,
    relevance: clamp(overall + (opts.hadReask ? -0.15 : 0.05)),
    completeness: clamp(overall + (opts.responseLength < 30 ? -0.2 : 0.05)),
    tone: clamp(overall),
  };
}

function clamp(v: number): number {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function fallbackScores(): QualityScores {
  return { overall: 0.5, relevance: 0.5, completeness: 0.5, tone: 0.5 };
}
