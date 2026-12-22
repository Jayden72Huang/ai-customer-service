import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {loadModule} from "./support/load-module.ts";
type Handler=typeof import("../src/modules/onboarding/server/pilot-handler");
const form={name:"Pilot operator",email:"pilot@example.test",website:"https://brand.example/products?private=discard#discard",market:"United States",need:"Help customers understand shipping and returns",consultationVolume:"21-100",contactConsent:true,source:"home"};
test("pilot HTTP intake persists one receipt, rejects changed retries and applies database rate limits",async()=>{
 const db=new PGlite();await db.exec(readFileSync("supabase/migrations/008_pilot_requests.sql","utf8"));
 const sql=async(parts:TemplateStringsArray,...values:unknown[])=>(await db.query(parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),values)).rows;
 const handler=loadModule<Handler>("src/modules/onboarding/server/pilot-handler.ts",{"@/core/database":{getDb:()=>sql}}).createPilotHandler({ready:()=>true});
 const req=(id=randomUUID(),value:unknown=form,origin="https://service.example")=>new Request("https://service.example/api/pilot/requests",{method:"POST",headers:{"content-type":"application/json",origin,"idempotency-key":id},body:JSON.stringify(value)});
 try{
  const id=randomUUID(),first=await handler(req(id));assert.equal(first.status,201);const receipt=(await first.json()).receipt;assert.equal(receipt.status,"received");assert.equal(receipt.replayed,false);assert.ok(receipt.reference);assert.equal(first.headers.get('cache-control'),'no-store');
  const replay=await handler(req(id));assert.equal(replay.status,200);assert.equal((await replay.json()).receipt.reference,receipt.reference);
  assert.equal((await handler(req(id,{...form,need:'A changed request with the same id'}))).status,409);
  const stored=await db.query<{ website: string; contact_consent: boolean }>("SELECT * FROM pilot_requests");assert.equal(stored.rows.length,1);assert.equal(stored.rows[0].website,"https://brand.example/products");assert.equal(stored.rows[0].contact_consent,true);
  const forbidden=await handler(req(randomUUID(),form,"https://other.example"));assert.equal(forbidden.status,403);
  assert.equal((await handler(req(randomUUID(),{...form,contactConsent:false}))).status,400);
  assert.equal((await handler(req(randomUUID(),{...form,email:'invalid'}))).status,400);
  assert.equal((await handler(req(randomUUID(),{...form,website:'https://user:password@brand.example/'}))).status,400);
  assert.equal((await handler(req(randomUUID(),{...form,need:'x'.repeat(13000)}))).status,413);
  assert.equal((await handler(req())).status,201);assert.equal((await handler(req())).status,201);
  const limited=await handler(req());assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'3600');assert.equal((await db.query<{ n: number }>('SELECT count(*)::int AS n FROM pilot_requests')).rows[0].n,3);
 }finally{await db.close();}
});
test("unconfigured pilot service fails closed without claiming an application was saved",async()=>{
 const module=loadModule<Handler>("src/modules/onboarding/server/pilot-handler.ts",{"@/core/database":{getDb:()=>{throw Error('must not connect');}}});
 const result=await module.createPilotHandler({ready:()=>false})(new Request('https://service.example/api/pilot/requests',{method:'POST'}));assert.equal(result.status,503);assert.ok((await result.json()).error);
});

test("pilot intake preserves demo attribution while keeping legacy and unknown entry sources safe", async () => {
 const db = new PGlite();
 try {
  await db.exec(readFileSync("supabase/migrations/008_pilot_requests.sql", "utf8"));
  const sql = async (parts: TemplateStringsArray, ...values: unknown[]) =>
   (await db.query(parts.reduce((text, part, i) => text + (i ? "$" + i : "") + part, ""), values)).rows;
  const handler = loadModule<Handler>("src/modules/onboarding/server/pilot-handler.ts", {"@/core/database": {getDb: () => sql}})
   .createPilotHandler({ready: () => true});
  const submit = async (source: string) => {
   const result = await handler(new Request("https://service.example/api/pilot/requests", {
    method: "POST",
    headers: {"content-type": "application/json", origin: "https://service.example", "idempotency-key": randomUUID()},
    body: JSON.stringify({...form, email: `${randomUUID()}@example.test`, source}),
   }));
   assert.equal(result.status, 201);
   return (await result.json()).receipt.reference;
  };
  const legacy = await submit("home");
  await db.exec(readFileSync("supabase/migrations/025_pilot_entry_sources.sql", "utf8"));
  const demo = await submit("demo");
  const unknown = await submit("https://example.test/arbitrary");
  const saved = await db.query<{id: string; source: string}>("SELECT id, source FROM pilot_requests");
  assert.deepEqual(Object.fromEntries(saved.rows.map(row => [row.id, row.source])), {
   [legacy]: "home",
   [demo]: "demo",
   [unknown]: "direct",
  });
 } finally {
  await db.close();
 }
});
