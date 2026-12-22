import {auth} from '@/core/auth/server';
import {getDb} from '@/core/database';
import {readJsonBody as integrationBody,HttpBodyError} from '@/shared/http/body';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {POST as onboardingUpdate} from '@/modules/onboarding/server/brand-handler';
export async function POST(request:Request){
 const session=await auth();if(!session?.user?.id)return Response.json({error:'Unauthorized'},{status:401});
 if(!sameApplicationOrigin(request,true))return Response.json({error:'Invalid request origin'},{status:403});
 try{const raw=await integrationBody(request) as Record<string,unknown>;if(!raw||typeof raw!=='object')return Response.json({error:'Invalid request'},{status:400});
 const rows=raw.site_id?await getDb()`SELECT id FROM sites WHERE id=${raw.site_id} AND owner_id=${session.user.id}`:await getDb()`SELECT id FROM sites WHERE api_key=${typeof raw.api_key==='string'?raw.api_key:''} AND owner_id=${session.user.id}`;
 if(!rows.length)return Response.json({error:'Website not found'},{status:404});const headers=new Headers(request.headers);headers.set('Content-Type','application/json');headers.delete('Content-Length');const result=await onboardingUpdate(new Request(request.url,{method:'POST',headers,body:JSON.stringify({site_id:rows[0].id,action:'installation',url:raw.url})}));const data=await result.json();if(!result.ok)return Response.json(data,{status:result.status});return Response.json({ok:!!data.installation_check?.script_found,message:data.installation_check?.note,installation_check:data.installation_check},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({ok:false,message:'Could not check the public brand page. No installation has been verified.'},{status:503});}
}
