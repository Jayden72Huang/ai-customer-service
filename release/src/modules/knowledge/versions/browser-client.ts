import { requestJson } from "@/shared/http/client";
import type {KnowledgeApi} from "./client-contracts";
const query=(site:string,other="")=>`/api/knowledge/versions?site_id=${encodeURIComponent(site)}${other}`;
export const browserKnowledgeApi:KnowledgeApi={
 importUrl:(site,url,signal)=>requestJson("/api/knowledge/import-url",{method:"POST",signal,body:JSON.stringify({site_id:site,url})}),
 preview:(site,version_id,question,signal)=>requestJson("/api/knowledge/versions",{method:"POST",signal,headers:{"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({site_id:site,action:"preview",version_id,question})}),
 state:(site,signal)=>requestJson(query(site),{signal,cache:'no-store'}),
 version:(site,id,signal)=>requestJson(query(site,`&version_id=${encodeURIComponent(id)}`),{signal,cache:'no-store'}),
 evaluation:(site,id,signal)=>requestJson(query(site,`&evaluation_id=${encodeURIComponent(id)}`),{signal,cache:'no-store'}),
 action:(site,action,input,requestId,signal)=>requestJson('/api/knowledge/versions',{method:'POST',signal,headers:{'Idempotency-Key':requestId},body:JSON.stringify({...input,site_id:site,action})}),
};
