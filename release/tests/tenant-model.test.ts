import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {loadModule} from "./support/load-module.ts";

test("tenant model contracts (local SQL, generated credentials, offline HTTP fixtures)",async t=>{
  const db = new PGlite();
  const owner = randomUUID(), otherOwner = randomUUID(), a = randomUUID(), b = randomUUID();
  const secretA = randomBytes(32).toString("hex"), secretB = randomBytes(32).toString("hex");
  const savedEnv = {...process.env};
  process.env.MODEL_CONNECTIONS_READY="true";
  process.env.MODEL_ENCRYPTION_KEY=randomBytes(32).toString("base64");
  process.env.DEEPSEEK_API_KEY=randomBytes(32).toString("hex");
  process.env.ANTHROPIC_API_KEY=randomBytes(32).toString("hex");
  const originalFetch=globalThis.fetch;
  let signedIn=owner;
  const calls:{endpoint:string; correctTenant:boolean; body:Record<string,unknown>; redirect?:string}[]=[];
  let status=200, truncated=false;
  function fixture(text:string) {
    const chunk=(content:string,end:string|null)=>"data: "+JSON.stringify({
      id:"fixture",model:"deepseek-v4-flash",created:1,object:"chat.completion.chunk",
      choices:[{index:0,delta:{content},finish_reason:end}],
    })+"\n\n";
    const bytes=new TextEncoder().encode(": keep-alive\n\n"+chunk(text,null)+(truncated?"":chunk("完成","stop")+"data: [DONE]\n\n"));
    return new Response(new ReadableStream({start(c){
      for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.slice(i,i+7));
      c.close();
    }}),{headers:{"Content-Type":"text/event-stream"}});
  }
  globalThis.fetch=async (url,init)=>{
    const body=JSON.parse(String(init?.body));
    const which=body.messages.at(-1).content;
    const expected=which==="second"?secretB:secretA;
    calls.push({endpoint:String(url),correctTenant:new Headers(init?.headers).get("authorization")==="Bearer "+expected,body,redirect:init?.redirect});
    if(status!==200)return new Response(expected,{status});
    return body.stream?fixture("测试"):Response.json({id:"fixture",model:"deepseek-v4-flash",created:1,
      choices:[{index:0,message:{role:"assistant",content:"accepted"},finish_reason:"stop"}]});
  };
  try{
    await db.exec("CREATE TABLE users(id UUID PRIMARY KEY); CREATE TABLE sites(id UUID PRIMARY KEY,owner_id UUID,name TEXT,settings JSONB DEFAULT '{}');");
    await db.exec(readFileSync("supabase/migrations/010_model_connections.sql","utf8"));
    await db.query("INSERT INTO users VALUES ($1),($2)",[owner,otherOwner]);
    await db.query("INSERT INTO sites(id,owner_id,name) VALUES ($1,$2,'A'),($3,$4,'B')",[a,owner,b,otherOwner]);
    const sql=async(parts:TemplateStringsArray,...values:unknown[])=>{
      const statement=parts.reduce((str,p,i)=>str+(i?"$"+i:"")+p,"");
      return (await db.query(statement,values)).rows;
    };
    const overrides={"@/core/database":{getDb:()=>sql},"@/core/auth/server":{auth:async()=>({user:{id:signedIn}})}};
    const cache=new Map<string,{exports:unknown}>();
    const handlers=loadModule<typeof import("../src/modules/models/server/handler")>("src/modules/models/server/handler.ts",overrides,cache);
    const chat=loadModule<typeof import("../src/core/ai/chat")>("src/core/ai/chat.ts",overrides,cache);
    const extra=loadModule<typeof import("../src/core/ai/call")>("src/core/ai/call.ts",overrides,cache);
    const endpoint="http://127.0.0.1/api/models/connections";
    const create=(site_id:string,key:string)=>handlers.POST(new Request(endpoint,{method:"POST",headers:{
      origin:"http://127.0.0.1","idempotency-key":randomUUID()
    },body:JSON.stringify({site_id,name:"Finance",action:"create",model:"deepseek-v4-flash",provider:"deepseek",key})}));
    const params={provider:"deepseek" as const,siteName:"Test",knowledgeEntries:[],messages:[{role:"user" as const,content:"first"}],siteId:a};
    const closed=(code:string)=>(error:unknown)=>{
      const e=error as {code:string;message:string};
      assert.equal(e.code,code);
      assert.ok(!e.message.includes(secretA)&&!e.message.includes(secretB));
      return true;
    };
    await t.test("no connection never uses platform keys",async()=>{
      await assert.rejects(chat.chatStream(params),closed("missing"));
      await assert.rejects(extra.callAI({siteId:a,prompt:"first"}),closed("missing"));
      assert.equal(calls.length,0);
    });
    await t.test("browser creation is refused before processing a credential",async()=>{
      const result=await handlers.POST(new Request(endpoint,{method:"POST",headers:{
        origin:"http://127.0.0.1","sec-fetch-mode":"cors","sec-fetch-site":"same-origin"
      },body:JSON.stringify({site_id:a,action:"create"})}));
      assert.equal(result.status,403);
    });
    const first=await create(a,secretA);
    assert.equal(first.status,201);
    const firstData=await first.json(), id=firstData.connection.id;
    signedIn=otherOwner;
    const second=await create(b,secretB);
    assert.equal(second.status,201);
    const other=(await second.json()).connection.id;
    const configuration={provider:"deepseek" as const,site_id:a,connection_id:id,model:"deepseek-v4-flash",style:"professional",site_name:"Test",pipeline:"lexical-v1" as const,prompt_version:"2026-11-09.3" as const};
    const evaluation={siteId:a,configuration,question:"first",evidence:"fixture",signal:AbortSignal.timeout(10000)};
    await t.test("owner API, encrypted storage, deny crossed sites and frozen mismatch",async()=>{
      assert.equal((await create(a,secretB)).status,404);
      assert.equal((await handlers.GET(new Request(endpoint+"?site_id="+a))).status,404);
      signedIn=owner;
      const list=await (await handlers.GET(new Request(endpoint+"?site_id="+a))).text();
      for(const text of [list,JSON.stringify(firstData)]){
        assert.ok(!text.includes(secretA)&&!text.includes("encrypted_secret")&&!text.includes("request_hash")&&!text.includes("platform"));
      }
      const rows=(await db.query("SELECT encrypted_secret FROM model_connections")).rows;
      assert.equal(rows.length,2);
      assert.ok(!JSON.stringify(rows).includes(secretA)&&!JSON.stringify(rows).includes(secretB));
      await assert.rejects(chat.chatStream({...params,connectionId:other}),closed("missing"));
      await assert.rejects(chat.chatStream({...params,siteId:b,runtimeConfiguration:configuration}),closed("mismatch"));
      await assert.rejects(chat.chatStream({...params,connectionId:id,runtimeConfiguration:{...configuration,connection_id:null}}),closed("missing"));
      await assert.rejects(chat.generateKnowledgeTestAnswer({...evaluation,siteId:b}),closed("mismatch"));
      await assert.rejects(chat.generateKnowledgeTestAnswer({...evaluation,configuration:{...configuration,model:"deepseek-v4-pro"}}),closed("mismatch"));
      assert.equal(calls.length,0);
    });
    const run=()=>chat.chatStream({...params,runtimeConfiguration:configuration});
    await t.test("streaming, split UTF-8, exact endpoint and isolated credentials on all paths",async()=>{
      const [stream,answer,analysis]=await Promise.all([run(),chat.generateKnowledgeTestAnswer(evaluation),extra.callAI({siteId:b,prompt:"second"})]);
      const reader=stream.getReader();
      assert.equal((await reader.read()).value,"测试");
      assert.equal((await reader.read()).value,"完成");
      assert.ok((await reader.read()).done);
      assert.equal(answer,"accepted");assert.equal(analysis,"accepted");
      assert.equal(calls.length,3);
      assert.equal(calls.filter(x=>x.body.stream).length,1);
      for(const c of calls){
        assert.ok(c.correctTenant);
        assert.equal(c.endpoint,"https://api.deepseek.com/chat/completions");
        assert.equal(c.redirect,"error");assert.equal(c.body.model,"deepseek-v4-flash");
        assert.deepEqual(c.body.thinking,{type:"disabled"});
        assert.ok(c.body.max_tokens===1024||c.body.max_tokens===4000);
      }
    });
    await t.test("all errors are bounded, sanitized and never retried",async()=>{
      for(const [http,code] of [[401,"auth"],[402,"balance"],[422,"parameters"],[429,"rate"],[503,"unavailable"],[504,"timeout"]] as const){
        status=http;
        const before=calls.length;
        await assert.rejects(run(),closed(code));
        await assert.rejects(chat.generateKnowledgeTestAnswer(evaluation),closed(code));
        assert.equal(calls.length,before+2);
      }
    });
    await t.test("interrupted answer and revoked connection fail closed",async()=>{
      status=200;truncated=true;
      const reader=(await run()).getReader();
      await reader.read();await assert.rejects(reader.read(),closed("unavailable"));
      const before=calls.length;
      await db.query("UPDATE model_connections SET revoked_at=now() WHERE id=$1",[id]);
      await assert.rejects(run(),closed("missing"));
      assert.equal(calls.length,before);
    });
  } finally {
    globalThis.fetch=originalFetch;
    for(const key of ["MODEL_CONNECTIONS_READY","MODEL_ENCRYPTION_KEY","DEEPSEEK_API_KEY","ANTHROPIC_API_KEY"]){
      if(savedEnv[key]===undefined)delete process.env[key];else process.env[key]=savedEnv[key];
    }
    await db.close();
  }
});
