import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
import {uuid_ossp} from "@electric-sql/pglite/contrib/uuid_ossp";
import {pgcrypto} from "@electric-sql/pglite/contrib/pgcrypto";
import {readFileSync,readdirSync} from "node:fs";
import {loadModule} from "./support/load-module.ts";

const base="src/modules/conversations/server/";
const policy=loadModule<typeof import("../src/modules/conversations/server/visitor-privacy")>(base+"visitor-privacy.ts");
const classify=loadModule<typeof import("../src/modules/conversations/server/classifier")>(base+"classifier.ts").classifyMessage;
const {visitorOutput}=loadModule<typeof import("../src/modules/conversations/server/visitor-output")>(base+"visitor-output.ts");
const address="visitor@example.invalid";
test("word boundaries preserve first-person consent and reject third-party contacts",()=>{
 const check=(text:string,granted:boolean)=>{
   const contact=policy.contactPolicy(text);
   assert.equal(contact.address,granted?address:null,text);
   assert.equal(contact.masked,true);
   assert.ok(!contact.message.includes(address));
 };
 for(const prefix of ["this email: ","THIS address: ","my other address here: ","my own mailbox: "])
   check("I consent to one reply at "+prefix+address+".",true);
 for(const prefix of ["his","HER","their","my client's","another customer's","my colleague’s","someone else's","a third-party","my customers'"])
   check("I consent to one reply at "+prefix+" email: "+address,false);
 for(const prefix of ["我同意一次邮件回复，请用本人邮箱","我同意一次邮件回复，请用我其他的邮箱","我授权就这笔账单回复一次，邮箱是"])
   check(prefix+address,true);
 for(const owner of ["他的","她的","他们的","其他客户","另一位用户的","同事的","别人","他人","客户的","她"])
   check("我同意一次邮件回复，请发至"+owner+"邮箱"+address,false);
 check("I consent to one reply at this email: "+address+". Do not contact me.",false);
 check("我同意一次邮件回复，"+address+"，但不要保存或联系。",false);
});
test("workflow guidance retains approved review steps without injecting brand facts",()=>{
 const {buildSystemPrompt}=loadModule<typeof import("../src/core/ai/chat")>("src/core/ai/chat.ts",{"./tenant-model":{}});
 const evidence="Check totals before downloading. No automatic dispatch.";
 const prompt=buildSystemPrompt("Fictional","professional",[],undefined,"en",evidence);
 assert.ok(prompt.includes(evidence));
 assert.match(prompt,/documented review before export/);
 assert.match(prompt,/explicit exclusion from missing information/);
 assert.doesNotMatch(prompt,/invoice_number|CSV|\.zip/i);
});
test("English and Chinese privacy decisions are restrictive",()=>{
 for(const q of ["I consent to one billing reply at ","I consent to one email reply at ","我同意用邮件就此事回复一次，"]){
   const c=policy.contactPolicy(q+address+". Do not repeat it.");assert.equal(c.address,address);assert.ok(!c.message.includes(address));
 }
 for(const q of ["I do not consent to one billing reply at ","I consent to one email reply at two@example.invalid and ","I consent to one reply at ","Do not save ","请勿保存或联系","Email me at ","Reach me via ","If I consent to one reply at "]){
   const c=policy.contactPolicy(q+address+" but do not contact me.");assert.equal(c.address,null);assert.ok(!c.message.includes(address));
 }
 assert.equal(policy.contactPolicy("I consent to one reply at my customer's address "+address).address,null);
 for(const q of ["未授权 "+address,"No thanks "+address,"Email me at "+address,"My phone is +1 (202) 555-0147","微信号：visitor123","foo＠example.invalid"]){
   const c=policy.contactPolicy(q);assert.equal(c.address,null);assert.ok(c.masked);assert.doesNotMatch(c.message,/visitor|555|example/);
 }
});
test("indirect requests, negative statements and model tags",()=>{
 for(const q of ["Would someone on your team mind taking a look at my billing issue?","Could a real person assist?","Can I speak to a representative?","麻烦安排同事帮我看看","能请真人处理吗"])assert.equal(classify(q).needs_human,true,q);
 for(const q of ["No human needed","Please don't transfer me to a representative","I do not want to speak with someone","不用转人工","不要找客服","请勿保存或联系，我只想在这里咨询账单。"])assert.equal(classify(q,"[NEEDS_HUMAN:NORMAL]").needs_human,false,q);
});
test("fragments never leak internal tags, visitor details, or unsupported promises",async()=>{
 const content="Please check [S1][S2]. My email is visitor@example.invalid. We will contact you tomorrow. [NEEDS_HUMAN:HIGH]";
 const stream=new ReadableStream<string>({start(c){for(const s of content)c.enqueue(s);c.close()}});
 const answer=await new Response(stream.pipeThrough(visitorOutput("email","public","",true)).pipeThrough(new TextEncoderStream())).text();
 assert.match(answer,/Please check/);assert.doesNotMatch(answer,/S1|S2|NEEDS|visitor|tomorrow/);
});

test("receipts outrank unsupported action claims and absent evidence",async()=>{
 for(const [question,answer,evidence,receipt,expected] of [
  ["billing","I have not taken any action on your request. Nothing is being saved.","evidence","A support task is on file.",/support task/],
  ["Is there an ERP connector?","No, we do not support that integration.","evidence","",/cannot verify/],
  ["How soon?","We promise to call tomorrow.","No matching approved evidence","","cannot confirm"]
 ] as const){
  const chunks=new ReadableStream<string>({start(c){for(const ch of answer)c.enqueue(ch);c.close()}});
  const result=await new Response(chunks.pipeThrough(visitorOutput(question,evidence,receipt,!!receipt)).pipeThrough(new TextEncoderStream())).text();
  assert.match(result,typeof expected==="string"?new RegExp(expected):expected);
  assert.doesNotMatch(result,/any action|saved|we do not support|tomorrow/);
 }
});
test("real PostgreSQL schema, owner inbox, contact scope and failure paths",async t=>{
 const db=new PGlite({extensions:{uuid_ossp,pgcrypto}});
 const env={...process.env};
 try{
 await db.exec("CREATE EXTENSION IF NOT EXISTS pgcrypto");
 for(const file of readdirSync("supabase/migrations").filter(s=>/^\d+.*sql$/.test(s)).sort())await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
 const a=randomUUID(),b=randomUUID(),u=randomUUID(),v=randomUUID();
 const sql=async(parts:TemplateStringsArray,...values:unknown[])=>(await db.query(parts.reduce((s,p,i)=>s+(i?"$"+i:"")+p,""),values)).rows;
 await db.query("INSERT INTO users(id,email,password_hash) VALUES($1,'a@example.invalid','disabled'),($2,'b@example.invalid','disabled')",[u,v]);
 await db.query("INSERT INTO sites(id,owner_id,name,api_key,settings) VALUES ($1,$2,'Site A','A',$5),($3,$4,'Site B','B',$5)",[a,u,b,v,JSON.stringify({escalation_email:"inbox@example.invalid"})]);
 Object.assign(process.env,{SUPPORT_OPERATIONS_READY:"true",CHAT_LIMITS_READY:"true",SUPPORT_NOTIFICATIONS_ENABLED:"false",APP_LOCAL_SANDBOX:"true",KNOWLEDGE_WORKFLOW_READY:"false",BILLING_SCHEMA_READY:"false",WAFFO_MODERATION_ENABLED:"false",WAFFO_LIVE_PAYMENTS_APPROVED:"false"});
 let actor=u,fail=false;
 const prompts:string[]=[];
 const overrides={"@/core/database":{getDb:()=>sql},"@/lib/auth":{auth:async()=>({user:{id:actor}})},
  "@/lib/ai":{chatStream:async(params:unknown)=>{
    prompts.push(JSON.stringify(params));if(fail)throw Error("fixture failure");
    return new ReadableStream<string>({start(c){for(const s of ["Details [S","1]. ","[NEEDS_HUM","AN:NORMAL]"])c.enqueue(s);c.close()}});
  }}};
 const chat=loadModule<typeof import("../src/modules/conversations/server/chat-handler")>(base+"chat-handler.ts",overrides);
 const conversations=loadModule<typeof import("../src/modules/conversations/server/conversation-handlers")>(base+"conversation-handlers.ts",overrides);
 const operations=loadModule<typeof import("../src/modules/operations/repository")>("src/modules/operations/repository.ts",overrides);
 const inbox=async()=> (await conversations.GET(new Request("http://localhost/?site_id="+a) as Parameters<typeof conversations.GET>[0])).json();
 const ask=async(message:string,conv:string|null=null,api_key="A",visitor_id="anon")=>{
  const r=await chat.POST(new Request("http://localhost/api/chat",{method:"POST",body:JSON.stringify({message,visitor_id,api_key,conversation_id:conv})}) as Parameters<typeof chat.POST>[0]);
  return {status:r.status,id:r.headers.get("X-Conversation-Id"),text:await r.text()};
 };
 const first=await ask("I consent to one billing reply at this email: "+address+". Do not repeat it.");
 assert.equal(first.status,200,first.text);assert.match(first.text,/one reply/);assert.doesNotMatch(first.text,/visitor@|NEEDS_HUMAN|\[S1\]/);
 await t.test("contact only on owner's conversation; no text leaks or duplicate tasks",async()=>{
  const again=await ask("Could someone help me?",first.id);assert.equal(again.status,200);
  const details=(await inbox()).conversations[0];assert.equal(details.visitor_email,address);assert.equal(details.metadata.contact_consent.scope,"one_support_reply");assert.equal(details.metadata.contact_consent.topic,"billing");assert.ok(details.metadata.contact_consent.message_id);
  assert.ok(!JSON.stringify(details.messages).includes(address));
  const ops=await operations.overview(u,a);assert.equal(ops.tasks.length,1);assert.equal(ops.notifications.length,1);assert.equal(ops.notifications[0].attempts,0);
  assert.equal((await ask("Reuse",first.id,"B")).status,404);assert.equal((await ask("Reuse",first.id,"A","other")).status,404);
  actor=v;assert.equal((await inbox()).conversations.length,0);assert.ok(!await operations.overview(v,a));actor=u;
 });
 await t.test("revocation and refusal with no automatic transfer",async()=>{
  const r=await ask("I revoke permission to contact me.",first.id);assert.match(r.text,/withdrawn/);
  const n=await ask("不用转人工，请勿保存或联系 "+address);assert.equal(n.status,200);assert.doesNotMatch(n.text,/visitor@/);
  const own=(await inbox()).conversations;assert.ok(own.every((x:{visitor_email:string|null})=>!x.visitor_email));
  assert.equal(own.find((x:{id:string})=>x.id===n.id).status,"open");
  assert.ok(!JSON.stringify(prompts).includes(address));
  for(const table of ["messages","interaction_logs","support_notifications","support_task_events"])assert.ok(!JSON.stringify((await db.query("select * from "+table)).rows).includes(address));
 });
 await t.test("other customers' email stays out of both tenant inboxes and model messages",async()=>{
  for(const question of ["I consent to one billing reply at his email: ","我同意一次邮件回复，请用另一位客户的邮箱"]){
   const result=await ask(question+address,null,"A",randomUUID());
   assert.equal(result.status,200);
   const detail=(await inbox()).conversations.find((c:{id:string})=>c.id===result.id);
   assert.equal(detail.visitor_email,null);assert.ok(!detail.metadata?.contact_consent);
   assert.ok(!JSON.stringify(detail.messages).includes(address));
   assert.ok(!result.text.includes(address));
   assert.ok(!JSON.stringify(prompts).includes(address));
  }
  actor=v;assert.equal((await inbox()).conversations.length,0);actor=u;
 });
 await t.test("unavailable contact handling fails closed before model invocation",async()=>{
  const count=prompts.length;
  process.env.SUPPORT_OPERATIONS_READY="false";
  try {
   const denied=await ask("I consent to one billing reply at "+address);
   assert.equal(denied.status,503);assert.equal(prompts.length,count);
   assert.doesNotMatch(denied.text,/recorded|visitor@/);
   assert.equal((await inbox()).conversations.find((r:{id:string})=>r.id===denied.id).visitor_email,null);
  } finally {process.env.SUPPORT_OPERATIONS_READY="true"}
 });
 await t.test("model failure preserves one requested task without exposing the contact",async()=>{
  fail=true;
  const decline=await ask("Do not transfer me to an agent. "+address);
  assert.equal(decline.status,500);
  assert.equal((await operations.overview(u,a)).tasks.filter((x:{conversation_id:string})=>x.conversation_id===decline.id).length,0);
  const failed=await ask("Can a real person help? "+address);assert.equal(failed.status,500);assert.doesNotMatch(failed.text,/visitor@/);
  assert.equal((await operations.overview(u,a)).tasks.filter((x:{conversation_id:string})=>x.conversation_id===failed.id).length,1);
  assert.ok(!JSON.stringify(prompts).includes(address));
 });
 }finally{process.env=env;await db.close()}
});
