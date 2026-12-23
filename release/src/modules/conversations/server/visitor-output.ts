import {maskContacts} from "./visitor-privacy";

const internal = /\s*[\[【]\s*(?:S\d+(?:\s*[,，-]\s*S?\d+)*|NEEDS_HUMAN\s*:\s*(?:HIGH|NORMAL))\s*[\]】]/gi;
const commitment = /\b(?:I|we|our team|a teammate|someone|an agent|support)\b.{0,36}\b(?:will|shall|promise|guarantee|already|have|has|'ve|'ll)\b.{0,45}\b(?:contact|call|email|reply|respond|sent|forwarded|notified|arranged|scheduled|escalated|created|opened)\b|(?:已经?|会|承诺|保证|确保|安排|明早|明天).{0,18}(?:转交|转接|联系您|联系你|回电|回访|通知|创建工单|回复您|回复你|发送邮件)/i;
const actions = /\b(?:take[n]? (?:any |no )?action|(?:no|any) action|nothing (?:was|has been|is being)|(?:flagged|forwarded|transferred|sent|notified|escalated)|(?:will|'ll) (?:get back|reach out|reply|call|email|contact))\b|采取.{0,6}行动|已.{0,5}(?:处理|安排|发出|提交|建单)|没有.{0,5}(?:行动|操作|转交|处理)/i;
const storage = /\b(?:save[ds]?|stor(?:ed|ing|age)|record(?:ed|ing)?|retain(?:ed|ing)?|collect(?:ed|ing)?|nothing is being|logg(?:ed|ing))\b|保存|保留|存储|记录|记下|登记|留存|收集/i;
const unsupported = /^(?:yes|no)[,.! ]|(?:\bdoes(?: not|n't)? (?:offer|provide|support|integrate|include)|\b(?:is|are) (?:un)?supported|we (?:do not |don't )?support|there is no (?:native )?(?:connector|integration)|\b(?:is|is not|isn't) compatible)|(?:不支持|无法对接|没有提供|支持直接|可以直接|不兼容|不提供|可以对接|能够对接)/i;
const uncertain = /cannot confirm|can.t confirm|not (?:documented|confirmed)|unable to (?:confirm|verify)|没有.{0,8}确认|不能确认|无法确认|尚未确认|没有.{0,6}依据/i;

// Hold a sentence until it is safe to release, including fragmented control
// tokens. The model's raw escalation signal never enters the visitor stream.
export function visitorOutput(question:string,evidence:string,receipt:string,masked:boolean) {
  const zh=/\p{Script=Han}/u.test(question);
  const integration=/\b(?:sync\w*|integrat\w*|connectors?|compatib\w*|erp)\b|对接|集成|兼容|自动同步/i.test(question);
  const noEvidence=evidence.startsWith("No matching approved evidence");
  const publicEmails=evidence.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi)||[];
  let pending="",sent=false;
  const fallback=integration
    ? (zh?"现有资料无法确认这项集成。请说明要连接的系统和目标操作，或向支持团队核实兼容性。":"I cannot verify this integration from the available information. Please specify the app and workflow or ask support to verify compatibility.")
    : (zh?"现有资料无法确认。请补充操作步骤或联系支持团队。":"I cannot confirm this from the available information. Please clarify the step or check with support.");
  function emit(part:string,controller:TransformStreamDefaultController<string>){
    const clean=maskContacts(part.replace(internal,"").replace(/[\[【](?:S\d*|NEEDS_HUMAN[^\]】]*)$/i,""),publicEmails);
    if(!clean.trim()||noEvidence||commitment.test(clean)||((masked||receipt)&&(storage.test(clean)||actions.test(clean))))return;
    if(integration&&unsupported.test(clean)&&!uncertain.test(clean))return;
    controller.enqueue(clean);
    sent=true;
  }
  return new TransformStream<string,string>({
    transform(chunk,controller){
      pending+=chunk;
      // Do not split internal markers, decimal values or email domains.
      const end=/(?<=[。！？])(?=.)|(?<=[.!?])\s+(?=\S)|\n+(?=\S)/gu;
      let start=0;
      for(const match of pending.matchAll(end)){
        const offset=match.index+match[0].length;
        if(pending.slice(start,offset).lastIndexOf("[")>pending.slice(start,offset).lastIndexOf("]"))continue;
        emit(pending.slice(start,offset),controller);
        start=offset;
      }
      pending=pending.slice(start);
    },
    flush(controller){
      emit(pending,controller);
      if(!sent&&!receipt)controller.enqueue(fallback);
      if(receipt)controller.enqueue((sent?"\n\n":"")+receipt);
    }
  });
}
