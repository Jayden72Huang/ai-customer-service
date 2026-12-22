// Keep this vocabulary finite. A syntactically valid slug can still be a user ID.
const sources = [
  "google", "bing", "baidu", "duckduckgo", "yahoo", "wechat", "weixin", "newsletter",
  "linkedin", "x", "twitter", "reddit", "facebook", "youtube", "github", "inflowx",
  "producthunt", "futurestack", "usefuturestack", "saashub", "alternativeto", "toolify",
  "aitools", "theresanaiforthat", "chatgpt", "perplexity", "gemini", "claude", "directory",
];
const media = ["organic", "referral", "social", "community", "email", "directory", "cpc", "paid_social", "listing"];
const campaigns = ["brand_support_pilot", "replyn", "launch", "directory", "producthunt", "chatbot", "quote-request-form", "self-service"];
const domains = [
  "google.com", "google.co.uk", "google.ca", "bing.com", "baidu.com", "duckduckgo.com", "yahoo.com",
  "weixin.qq.com", "linkedin.com", "x.com", "twitter.com", "t.co", "reddit.com", "facebook.com",
  "youtube.com", "github.com", "inflowx.ai", "inflowx.cn", "producthunt.com", "usefuturestack.com",
  "saashub.com", "alternativeto.net", "toolify.ai", "theresanaiforthat.com", "chatgpt.com",
  "perplexity.ai", "claude.ai",
];

function channel(params: URLSearchParams, name: string, allowed: string[]) {
  const values = params.getAll(name);
  if (values.length !== 1) return;
  const code = values[0].toLowerCase();
  return allowed.find(value => value === code);
}

function externalReferrer(raw: string) {
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return "";
    const domain = domains.find(host => url.hostname === host || url.hostname.endsWith("." + host));
    return domain ? "https://" + domain + "/" : "";
  } catch {
    return "";
  }
}

export function landingFields(search: string, referrer: string) {
  const params = new URLSearchParams(search);
  const ref = channel(params, "ref", sources);
  const source = channel(params, "utm_source", sources) ?? ref;
  const medium = channel(params, "utm_medium", media) ?? (ref && source === ref ? "referral" : undefined);
  const campaign = channel(params, "utm_campaign", campaigns);
  return {
    page_referrer: externalReferrer(referrer),
    ...(source && { campaign_source: source }),
    ...(medium && { campaign_medium: medium }),
    ...(campaign && { campaign_name: campaign }),
    ...(ref && { referral_code: ref }),
  };
}

export function analyticsDenied(browser: Navigator, commands: unknown[] = []) {
  if (browser.doNotTrack === "1" || ("globalPrivacyControl" in browser && browser.globalPrivacyControl)) return true;
  let denied = false;
  for (const entry of commands) {
    const command = entry as [string, string, { analytics_storage?: string }?] | null;
    if (command?.[0] !== "consent") continue;
    const state = command[2]?.analytics_storage;
    if (state === "denied" || state === "granted") denied = state === "denied";
  }
  return denied;
}

export function configureGoogle(command: (...args: unknown[]) => void, id: string, landing: ReturnType<typeof landingFields>) {
  // The SDK can issue a default view at "js" even if the destination config
  // disables it. Set both scopes before startup and emit views only in visit().
  command("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  const settings = {
    ...landing,
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  };
  command("set", settings);
  command("config", id, { ...settings });
  command("js", new Date());
}
