import {getDb} from "@/core/database";
import {ModelConnectionError} from "@/modules/models/contracts";

const email = /[a-z0-9.!#$%&'*+/=?^_{}|~-]+\s*@\s*[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const phone = /(?:\+?\d[\d .()\t\-–]{5,}\d)/g;
const handle = /(?:\b(?:telegram|wechat|whatsapp)|微信(?:号)?|电报)\s*[:：=]?\s*[@\w.-]{4,}|@[a-z0-9_]{3,}/gi;
const normalize = (s:string) => s.normalize("NFKC").replace(/[\u200b-\u200f\u2060\ufeff]/g,"").replace(/[’‘]/g,"'");

export function maskContacts(text:string, allowed:readonly string[] = []) {
  const keep = new Set(allowed.map(s=>s.toLowerCase()));
  const normalized=normalize(text);
  const safe=normalized
    .replace(email, s=>keep.has(s.toLowerCase()) ? s : "[email removed]")
    .replace(phone, "[number removed]")
    .replace(handle, (s,i,original:string)=>s.startsWith("@") && /[\w.+-]/.test(original[i-1]||"") ? s : "[contact removed]");
  return safe===normalized ? text : safe;
}

export function contactPolicy(raw:string) {
  const plain = normalize(raw);
  const addresses = plain.match(email) || [];
  const message = maskContacts(plain);
  const masked = message!==plain;
  // An explicit refusal wins, even alongside an affirmative phrase. A request
  // not to repeat the address is independent of a single permission to reply.
  const refused = /\b(?:no|not|never|don't)\b.{0,32}\b(?:or|and)\s+(?:contact|store|save|use|email|retain)|(?:不要|请勿|勿|禁止|不准).{0,10}(?:或|并|和|及)(?:联系|保存|留资)|\b(?:no|never|without|decline|withdraw|revoke|refuse|not|don't|cannot|can't)\b(?!\s+(?:repeat|echo|quote|display|show|print)\b)[^.!?\n]{0,50}\b(?:consent|email|reply|respond|save|keep|contact|record|store|retain|reach|permission|use|call|follow up)\b|(?:不要|勿|不许|不准|禁止|不同意|拒绝|撤回|撤销|别|不能|不想|无需)(?!复述|重复|回显|展示|显示).{0,15}(?:保存|同意|联系|留|记录|存储|记住|授权|使用|回访|回电|邮件|回复)|\bopt[ -]out\b/i.test(message);
  const withdraw = /\b(?:withdraw|revoke|cancel)\b.{0,24}\b(?:consent|permission|follow.up)\b|(?:撤回|撤销|取消).{0,8}(?:授权|同意|联系|回访)/i.test(message);
  const single = /(?:^|[.!?\n]\s*)I (?:explicitly )?(?:consent to|authorize|agree to|give permission for) (?:one|a single) (?:billing |support |email ){0,3}(?:response|reply|follow[- ]?up|email)\b[^.!?\n]{0,48}\[email removed\]|(?:^|[。！？，\n])\s*我(?:明确)?(?:同意|授权|允许)[^。！？\n]{0,55}(?:一次|一封)[^。！？\n]{0,40}(?:回复|联系|回访|邮件)|(?:^|[。！？，\n])\s*我(?:明确)?(?:同意|授权|允许)[^。！？\n]{0,55}(?:回复|联系|回访)[^。！？\n]{0,20}一次/i.test(message);
  // Do not attach a third party's address or a pasted quotation.
  // Match English possessives as words ("this", "here" and "other" are
  // not pronouns). Chinese ownership markers don't need word separators.
  const englishOwner = /\b(?:theirs?|his|hers?|him|them|(?:customer|client|colleague|coworker|someone else)'s|(?:another|other|different)\s+(?:customer|client|user)|third[- ]party|on behalf of)\b|\b(?:customers|clients|colleagues)'/i;
  const chineseOwner = /他人|别人|其[他它](?:人|客户|用户)|另一(?:位|个|名)?(?:客户|用户)|(?:客户|用户|同事)的|(?<!其)[他她]们?(?:的|邮箱|邮件地址)|代收|代替(?:客户|用户|同事)/;
  const thirdParty = englishOwner.test(message) || chineseOwner.test(message);
  const address = addresses[0] ?? "";
  const granted = !thirdParty && !withdraw && !refused && single && addresses.length===1 && address.length<=254 &&
    /^[\w%+-]+(?:\.[\w%+-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(address) &&
    !/["“”]|(?:\bif\b|hypothetically|example:|假如|如果|示例|假设|转述)/i.test(message);
  return {message,masked,refused,withdraw,address:granted?address:null};
}

type Contact = ReturnType<typeof contactPolicy>;
type Classification = {needs_human:boolean;category:string;reason?:string};
export async function recordRequest(site:string,conversation:string,visitor:string,
  messageId:string,contact:Contact,request:Classification) {
  const transfer=request.needs_human || !!contact.address;
  const receipt={queued:false,consented:false,withdrawn:false};
  if(!transfer&&!contact.withdraw)return receipt;
  if(process.env.SUPPORT_OPERATIONS_READY!=="true"){
    if(contact.address||contact.withdraw)throw new ModelConnectionError("Contact storage unavailable",503);
    return receipt;
  }
  const sql=getDb();
  const state = contact.address ? "granted" : contact.withdraw ? "withdrawn" : null;
  // The existing support trigger creates one active task and one notification
  // in this update. Never copy the address to message text, logs or metadata.
  const [row]=await sql`UPDATE conversations c SET
    visitor_email=CASE WHEN ${state}::text IS NULL THEN c.visitor_email ELSE ${contact.address}::text END,
    metadata=CASE WHEN ${state}::text IS NULL THEN c.metadata ELSE COALESCE(c.metadata,'{}'::jsonb) ||
      jsonb_build_object('contact_consent',jsonb_build_object('state',${state}::text,'scope','one_support_reply',
        'channel','email','topic',${request.category}::text,'message_id',${messageId}::uuid,'at',clock_timestamp())) END,
    needs_human=c.needs_human OR ${transfer},status=CASE WHEN ${transfer} THEN 'waiting_human' ELSE c.status END,
    category=CASE WHEN ${transfer} THEN ${request.category} ELSE c.category END,
    priority=CASE WHEN ${request.reason?.includes("high")||false} THEN 'high' ELSE c.priority END
    WHERE c.id=${conversation} AND c.site_id=${site} AND c.visitor_id=${visitor}
      AND c.status NOT IN ('closed','resolved') AND EXISTS
        (SELECT 1 FROM messages m WHERE m.id=${messageId} AND m.conversation_id=c.id AND m.role='user')
    RETURNING c.id`;
  if(!row)throw new ModelConnectionError("Request unavailable",503);
  const [actual]=await sql`SELECT
    EXISTS (SELECT 1 FROM support_tasks t WHERE t.site_id=c.site_id AND t.conversation_id=c.id AND t.closed_at IS NULL) AS queued,
    c.metadata->'contact_consent'->>'message_id'=${messageId} AS current,
    c.visitor_email IS NOT NULL AS present
    FROM conversations c WHERE c.id=${conversation} AND c.site_id=${site} AND c.visitor_id=${visitor}`;
  if(!actual || (transfer&&!actual.queued) || (state&&(!actual.current||actual.present!==!!contact.address)))
    throw new ModelConnectionError("Request could not be verified",503);
  return {queued:transfer&&!!actual.queued,consented:!!contact.address,withdrawn:contact.withdraw};
}

export function receiptText(contact:Contact, result:Awaited<ReturnType<typeof recordRequest>>) {
  const zh=/\p{Script=Han}/u.test(contact.message);
  const facts:string[]=[];
  if(result.consented)facts.push(zh?"已授权并登记邮箱，仅供本次咨询回复一次。":"Your email was recorded for one reply to this support request only.");
  else if(result.withdrawn)facts.push(zh?"已撤销本会话的邮件联系授权并移除联系邮箱。":"Email permission was withdrawn and the contact address removed from this conversation.");
  else if(contact.masked)facts.push(zh?"本条消息的联系方式已遮盖，未登记为联系人。":"Contact details in this message were redacted and were not added as a contact.");
  if(result.queued)facts.push(zh?"人工待办已登记，尚不能确认联系或回复时间。":"A support task is on file. Contact and response time are unconfirmed.");
  return facts.join(zh?"":" ");
}
