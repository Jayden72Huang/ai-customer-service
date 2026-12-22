import {NextRequest} from "next/server";
import {eligibleTaskSites} from "./task-scope";
import {runSiteOperations} from "@/modules/operations/cron";
export const maxDuration=120;
/** Draft from explicitly confirmed human replies; raw AI replies are never a source. */
export async function POST(req:NextRequest){
 if(process.env.SUPPORT_OPERATIONS_READY!=="true")return Response.json({error:"Confirmed-source operations are not configured"},{status:503});
 const sites=await eligibleTaskSites(req);if(sites instanceof Response)return sites;
 const deadline=Date.now()+45000,results:Record<string,unknown>[]=[];
 for(const site of sites){if(Date.now()>deadline)break;try{const run=await runSiteOperations(String(site.owner_id),String(site.id),'weekly');results.push({site:site.name,qa_added:0,proposals_created:run.learning_results.filter((v:unknown)=>!!v&&typeof v==='object'&&'suggestion_id'in v).length,source_mode:'owner_confirmed_human_reply',...run});}catch{results.push({site:site.name,qa_added:0,error:'Confirmed-source weekly processing failed; no success was recorded'});}}
 return Response.json({processed:results.length,remaining_sites:sites.length-results.length,results});
}
