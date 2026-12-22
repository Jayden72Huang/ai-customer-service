import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {knowledgeFixture} from './support/knowledge-fixture.ts';
import {loadModule} from './support/load-module.ts';
async function fixture(){
 const f=await knowledgeFixture();
 await f.db.exec("ALTER TABLE sites ADD COLUMN api_key TEXT;CREATE TABLE conversations(id UUID PRIMARY KEY DEFAULT gen_random_uuid(),site_id UUID REFERENCES sites(id),visitor_id TEXT,status TEXT);CREATE TABLE messages(id UUID PRIMARY KEY DEFAULT gen_random_uuid(),conversation_id UUID REFERENCES conversations(id),role TEXT,content TEXT,classification JSONB,created_at TIMESTAMPTZ DEFAULT now());");
 await f.db.query("UPDATE sites SET api_key=CASE WHEN id=$1 THEN 'public-limit-fixture' ELSE 'other-widget' END,settings=jsonb_build_object('max_messages_per_hour',2)",[f.site]);
 await f.db.exec(readFileSync('supabase/migrations/012_widget_message_limits.sql','utf8'));
 const accept=async(visitor:string,question='A real bounded fixture question',site=f.site,key='public-limit-fixture',conversation:string|null=null)=>(await f.db.query<{result:{accepted:boolean;conversation_id:string;retry_after:number;site:{id:string}}}>('SELECT accept_widget_message($1,$2,$3,$4,$5) AS result',[site,key,conversation,visitor,question])).rows[0].result;
 return {...f,accept};
}
test('the existing site hourly cap counts accepted turns across visitor IDs, preserves tenant boundaries and rolls back failed writes',async()=>{
 const f=await fixture();try{
  // These are queued actual DB calls. PGlite tests database effects, not multi-host load.
  const requests=await Promise.all(Array.from({length:5},(_,i)=>f.accept('rotated-visitor-'+i)));
  assert.equal(requests.filter(r=>r.accepted).length,2);assert.equal((await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM messages')).rows[0].n,2);assert.equal((await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM conversations')).rows[0].n,2);
  for(const denied of requests.filter(r=>!r.accepted)){assert.ok(denied.retry_after>0&&denied.retry_after<=3600);assert.equal(denied.site,undefined);}
  assert.equal((await f.accept('other','Other brand question',f.sibling,'other-widget')).accepted,true);
  await assert.rejects(f.accept('rotated-visitor-0','Question',f.site,'wrong-widget'),(e:unknown)=>(e as {code:string}).code==='P0401');
  const first=requests.find(r=>r.accepted)!;await assert.rejects(f.accept('wrong-visitor','Question',f.site,'public-limit-fixture',first.conversation_id),(e:unknown)=>(e as {code:string}).code==='P0404');
  await f.db.query("UPDATE messages SET created_at=now()-interval '61 minutes' WHERE conversation_id IN(SELECT id FROM conversations WHERE site_id=$1)",[f.site]);
  assert.equal((await f.accept('new-window')).accepted,true);
  const count=Number((await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM conversations')).rows[0].n);
  await f.db.exec("ALTER TABLE messages ADD CONSTRAINT reject_fixture CHECK(content<>'REJECTED fixture question') NOT VALID");
  await assert.rejects(f.accept('failed-write','REJECTED fixture question'));assert.equal(Number((await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM conversations')).rows[0].n),count);
  assert.equal((await f.accept('after-rollback')).accepted,true);
 }finally{await f.db.close();}
});
test('HTTP rejects oversized input before DB work and stops model calls and writes after the site cap',async()=>{
 const f=await fixture();const envKeys=['CHAT_LIMITS_READY','KNOWLEDGE_WORKFLOW_READY'] as const,previous=envKeys.map(k=>process.env[k]);let providerCalls=0,dbReads=0;
 process.env.CHAT_LIMITS_READY='true';delete process.env.KNOWLEDGE_WORKFLOW_READY;
 try{
  await f.db.query("UPDATE sites SET settings=jsonb_build_object('max_messages_per_hour',1) WHERE id=$1",[f.site]);
  const route=loadModule<typeof import('../src/modules/conversations/server/chat-handler')>('src/modules/conversations/server/chat-handler.ts',{...f.overrides,'@/lib/db':{getDb:()=>{dbReads++;return f.overrides['@/core/database'].getDb();}},'@/lib/premium':{isPremiumUser:async()=>false},'@/lib/ai':{chatStream:async()=>{providerCalls++;throw Error('Fixture model failure without real provider use');}}});
  const request=(input:unknown)=>new Request('https://service.example/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)}),body={api_key:'public-limit-fixture',visitor_id:'visitor-1',message:'Bounded fixture question'};
  assert.equal((await route.POST(request({junk:'x'.repeat(17000)}) as never)).status,413);assert.equal((await route.POST(request(null) as never)).status,400);assert.equal(dbReads,0);
  process.env.CHAT_LIMITS_READY='false';assert.equal((await route.POST(request(body) as never)).status,503);assert.equal(providerCalls,0);assert.equal((await f.db.query<{ n: number }>('SELECT count(*)::int n FROM messages')).rows[0].n,0);
  process.env.CHAT_LIMITS_READY='true';const first=await route.POST(request(body) as never);assert.equal(first.status,500);assert.ok(first.headers.get('x-conversation-id'));assert.equal(providerCalls,1);
  const second=await route.POST(request({...body,visitor_id:'visitor-2'}) as never);assert.equal(second.status,429);assert.ok(Number(second.headers.get('retry-after'))>0);assert.match(second.headers.get('access-control-expose-headers')||'',/Retry-After/);assert.equal(providerCalls,1);
  assert.equal((await f.db.query<{ n: number }>('SELECT count(*)::int n FROM messages')).rows[0].n,1);assert.equal((await f.db.query<{ n: number }>('SELECT count(*)::int n FROM conversations')).rows[0].n,1);
 }finally{envKeys.forEach((k,i)=>{if(previous[i]===undefined)delete process.env[k];else process.env[k]=previous[i];});await f.db.close();}
});
