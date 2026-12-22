import {NextRequest} from "next/server";
import {auth} from "@/core/auth/server";
import {sameApplicationOrigin} from "@/shared/security/origin";
import {isUuid} from "@/shared/security/identifiers";
import {readJsonBody} from "@/shared/http/body";
import {owner} from "@/modules/operations/repository";
export const maxDuration=60;
/** Replaced by the confirmed human-source workflow; never evolve from AI replies. */
export async function POST(req:NextRequest){
 const session=await auth();if(!session?.user?.id)return Response.json({error:'Unauthorized'},{status:401});
 if(!sameApplicationOrigin(req,true))return Response.json({error:'Invalid request origin'},{status:403});
 const body=await readJsonBody(req,4000).catch(()=>null) as {site_id?:unknown}|null;
 if(!isUuid(body?.site_id))return Response.json({error:'Choose a website'},{status:400});
 if(!await owner(session.user.id,body.site_id))return Response.json({error:'Website not found'},{status:404});
 return Response.json({evolved:false,proposed:false,error:'请先确认人工最终回复及可复用依据，再生成知识候选；AI旧回答不能作为自动进化的事实来源。',next:{endpoint:'/api/operations',actions:['confirm_source','generate','promote']}},{status:409});
}
