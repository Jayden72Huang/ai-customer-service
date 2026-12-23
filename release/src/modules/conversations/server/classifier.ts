import type { Classification } from "@/shared/contracts/legacy";

// Keyword-based escalation detection (Layer 2 fallback)
const HIGH_KEYWORDS = [
  "hacked", "被盗", "被黑", "account locked", "账号锁",
  "cannot login", "无法登录", "data loss", "数据丢失",
  "unauthorized", "security breach", "stolen", "重复扣款",
];

const NORMAL_KEYWORDS = [
  "bug", "error", "报错", "crash", "打不开", "不工作", "doesn't work",
  "broken", "human", "人工", "转人工", "live agent", "complaint", "投诉",
  "slow", "很慢", "loading",
];

const CATEGORY_PATTERNS: [RegExp, string][] = [
  [/refund|退款|charge|扣款|payment|付款|billing|账单|price|价格/i, "billing"],
  [/login|登录|password|密码|account|账号|register|注册|sign up/i, "account"],
  [/bug|error|crash|报错|打不开|不工作|doesn't work|broken|fail/i, "technical"],
  [/feature|功能|suggest|建议|hope|希望|wish|想要/i, "feature_request"],
  [/how|怎么|what|什么|where|哪里|when|tutorial|教程/i, "general_inquiry"],
];

export function declinesHandoff(message:string) {
  const normalized=message.toLowerCase().replace(/[’‘]/g,"'");
  return /\b(?:don't|do not|no|not|never|without|won't|avoid)\b[^.!?;\n]{0,40}\b(?:human|person|someone|agent|representative|team|escalat\w*|handoff|transfer|support staff)\b|(?:不要|不需要|别|不用|无需|拒绝|不想|不必|勿|不希望).{0,15}(?:转接|人工|真人|客服|专员|同事|升级)|只想在这里咨询|(?:human|agent|人工|真人)(?: is)? (?:not needed|unnecessary)|(?:人工|真人)(?:就)?(?:算了|不用|不需要)/i.test(normalized);
}

export function classifyMessage(
  userMessage: string,
  aiResponse?: string
): Classification {
  const user = userMessage.toLowerCase();
  const matches=(keyword:string)=>/[\u3400-\u9fff]/.test(keyword)?user.includes(keyword):new RegExp('\\b'+keyword.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i').test(user);
  const actionRequest=/\b(?:refund (?:me|my)|(?:issue|process|execute) (?:a |my |the )?refund|charged (?:me )?twice|delete my account)\b|给我退款|帮我退款|我要退款|申请退款|注销我的账号/.test(user);

  const normalized=user.replace(/[’‘]/g,"'");
  const declined=declinesHandoff(userMessage);
  const indirect=/\b(?:someone|somebody|(?:a )?real person|your team|support (?:team|staff|representative)|a representative)\b.{0,65}\b(?:assist|help|look|review|check|take|handle|respond|answer|call|reach|contact|advise)\b|\b(?:speak|talk|chat|connect|transfer|refer|escalate|pass|forward|put me through)\b.{0,38}\b(?:person|someone|agent|representative|team|staff|support)\b|(?:能否|能不能|帮忙|麻烦|方便|希望|想|能|请|让|找|转).{0,20}(?:真人|同事|客服|专员|工作人员|人来|团队|人帮)|(?:真人|客服|工作人员|同事|专员).{0,15}(?:帮|处理|看看|核实|跟进)/i.test(normalized);
  // Check AI-tagged escalation (Layer 1)
  let needsHuman = false;
  let priority: "high" | "normal" | "low" = "low";

  if (aiResponse?.includes("[NEEDS_HUMAN:HIGH]")) {
    needsHuman = true;
    priority = "high";
  } else if (aiResponse?.includes("[NEEDS_HUMAN:NORMAL]")) {
    needsHuman = true;
    priority = "normal";
  }

  // Keyword fallback (Layer 2)
  if (!needsHuman) {
    if (actionRequest || HIGH_KEYWORDS.some(matches)) {
      needsHuman = true;
      priority = "high";
    } else if (indirect || NORMAL_KEYWORDS.some(matches)) {
      needsHuman = true;
      priority = "normal";
    }
  }

  if (declined) needsHuman = false;

  // Category detection
  let category = "general_inquiry";
  for (const [pattern, cat] of CATEGORY_PATTERNS) {
    if (pattern.test(userMessage)) {
      category = cat;
      break;
    }
  }

  return {
    category,
    confidence: needsHuman ? 0.9 : 0.7,
    needs_human: needsHuman,
    reason: needsHuman
      ? `Detected escalation signal (priority: ${priority})`
      : undefined,
  };
}

// Strip escalation tags from AI response before showing to user
export function cleanAIResponse(response: string): string {
  return response
    .replace(/\[NEEDS_HUMAN:(HIGH|NORMAL)\]/g, "")
    .trim();
}
