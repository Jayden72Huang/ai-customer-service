import { sameApplicationOrigin } from "@/shared/security/origin";
import { getDb } from "@/core/database";
import { OnboardingError, pilotInput, requestFingerprint, type PilotReceipt } from "../contracts";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export function createPilotHandler({ready=()=>process.env.PILOT_REQUESTS_READY==="true",sql=getDb}:{ready?:()=>boolean;sql?:typeof getDb}={}) {
 return async function POST(request:Request){
  try{
   if(!ready())throw new OnboardingError("Pilot intake is not available yet. Please try again later.",503);
   if(!sameApplicationOrigin(request,true))throw new OnboardingError("Please submit this form from our website.",403);
   if(!request.headers.get("content-type")?.startsWith("application/json"))throw new OnboardingError("Use the application form.",415);
   const reader=request.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
   if(reader){try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>12000){await reader.cancel();throw new OnboardingError("The request is too large.",413);}chunks.push(part.value);}}finally{reader.releaseLock();}}
   let raw:unknown;try{raw=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{throw new OnboardingError("Please check the form and try again.");}
   const input=pilotInput(raw,request.headers.get("idempotency-key"));
   const rows=await sql()`SELECT submit_pilot_request(${JSON.stringify({...input,fingerprint:requestFingerprint(input)})}::jsonb) AS receipt`;
   const receipt=rows[0]?.receipt as PilotReceipt|undefined;if(!receipt?.reference)throw new Error("Missing receipt");
   return Response.json({receipt},{status:receipt.replayed?200:201,headers});
  }catch(error){
   const db=error as {code?:string;message?:string};const known=error instanceof OnboardingError?error:db.code==="P0409"||db.code==="P0429"?new OnboardingError(db.message||"Request rejected",Number(db.code.slice(2))):new OnboardingError("We could not save the request. Your form is still here; please try again.",503);
   return Response.json({error:known.message},{status:known.status,headers:{...headers,...(known.status===429?{"Retry-After":"3600"}:{})}});
  }
 };
}
export const POST=createPilotHandler();
