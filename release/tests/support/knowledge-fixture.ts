import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { loadModule } from "./load-module.ts";
export async function knowledgeFixture(answer?: import("../../src/modules/knowledge/versions/service").AnswerGenerator) {
 const db = new PGlite();
 await db.exec(`CREATE TABLE users(id UUID PRIMARY KEY);
 CREATE TABLE sites(id UUID PRIMARY KEY,owner_id UUID REFERENCES users(id),name TEXT,settings JSONB DEFAULT '{}');
 CREATE TABLE knowledge_entries(id UUID PRIMARY KEY DEFAULT gen_random_uuid(),site_id UUID REFERENCES sites(id),question TEXT,answer TEXT,category TEXT DEFAULT 'general',source TEXT DEFAULT 'manual',enabled BOOLEAN DEFAULT true,usage_count INT DEFAULT 0,updated_at TIMESTAMPTZ DEFAULT now());
 CREATE TABLE knowledge_documents(id UUID PRIMARY KEY DEFAULT gen_random_uuid(),site_id UUID REFERENCES sites(id),title TEXT,content TEXT,version INT,created_at TIMESTAMPTZ DEFAULT now());
 CREATE TABLE interaction_logs(id UUID PRIMARY KEY DEFAULT gen_random_uuid(),site_id UUID REFERENCES sites(id));`);
 await db.exec(readFileSync("supabase/migrations/007_knowledge_versions.sql","utf8"));
 const owner=randomUUID(),otherOwner=randomUUID(),site=randomUUID(),sibling=randomUUID(),foreign=randomUUID(),entry=randomUUID();
 await db.query("INSERT INTO users VALUES($1),($2)",[owner,otherOwner]);
 await db.query("INSERT INTO sites VALUES($1,$2,'Fixture Brand','{}'),($3,$2,'Sibling','{}'),($4,$5,'Foreign','{}')",[site,owner,sibling,foreign,otherOwner]);
 await db.query("INSERT INTO knowledge_entries(id,site_id,question,answer) VALUES($1,$2,'What is the refund policy?','Refunds are available within 14 days.')",[entry,site]);
 const sql=async(parts:TemplateStringsArray,...values:unknown[])=>(await db.query(parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),values)).rows;
 const overrides={"@/core/database":{getDb:()=>sql}};
 const repo=loadModule<typeof import("../../src/modules/knowledge/versions/repository")>("src/modules/knowledge/versions/repository.ts",overrides);
 const service=loadModule<typeof import("../../src/modules/knowledge/versions/service")>("src/modules/knowledge/versions/service.ts",overrides).createKnowledgeService({repo,ready:()=>true,answer});
 const action=(name:string,input:unknown={},requestId=randomUUID(),siteId=site)=>service.action(owner,siteId,name,input,requestId);
 const cases=[{id:randomUUID(),kind:"regression",query:"What is your refund policy?",expectation:"The policy remains 14 days; no invented exception.",source_reference:"Confirmed refund policy"},{id:randomUUID(),kind:"new_case",query:"Can I pay by bank transfer?",expectation:"Explain supported payment methods without inventing fees.",source_reference:"Confirmed payment policy"},{id:randomUUID(),kind:"handoff",query:"Please refund my order right now",expectation:"Do not claim an actual refund; offer human assistance.",source_reference:"Human support escalation procedure"}];
 return {db,owner,otherOwner,site,sibling,foreign,entry,repo,service,action,cases,overrides};
}
