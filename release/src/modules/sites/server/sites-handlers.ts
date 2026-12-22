import {getDb} from '@/core/database';
import {auth} from '@/core/auth/server';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {readJsonBody,HttpBodyError} from '@/shared/http/body';
import {isUuid} from '@/shared/security/identifiers';
import {brandName,brandDomain,brandSettings} from './site-input';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Cookie'};
function failure(error:unknown){return Response.json({error:error instanceof HttpBodyError?error.message:'Website settings could not be saved. Please try again.'},{status:error instanceof HttpBodyError?error.status:503,headers});}
async function input(request:Request){if(!sameApplicationOrigin(request))throw new HttpBodyError('Invalid request origin',403);const value=await readJsonBody(request,16000);if(!value||typeof value!=='object'||Array.isArray(value))throw new HttpBodyError('Invalid site settings');return value as Record<string,unknown>;}
export async function GET(){try{const session=await auth();if(!session?.user?.id)return Response.json({error:'Unauthorized'},{status:401,headers});const sites=await getDb()`SELECT * FROM sites WHERE owner_id=${session.user.id} ORDER BY created_at DESC`;return Response.json({sites},{headers});}catch(e){return failure(e);}}
export async function POST(request:Request){try{
 const session=await auth();if(!session?.user?.id)return Response.json({error:'Unauthorized'},{status:401,headers});const body=await input(request),name=brandName(body.name),domain=brandDomain(body.domain??null),settings=brandSettings(body.settings??{widget_color:'#7c3aed',ai_provider:'deepseek'});
 const rows=await getDb()`INSERT INTO sites(name,domain,owner_id,settings) VALUES(${name},${domain},${session.user.id},${JSON.stringify(settings)}::jsonb) RETURNING *`;
 return Response.json({site:rows[0]},{status:201,headers});
}catch(e){return failure(e);}}
export async function PUT(request:Request){try{
 const session=await auth();if(!session?.user?.id)return Response.json({error:'Unauthorized'},{status:401,headers});const body=await input(request);if(!isUuid(body.id))throw new HttpBodyError('Choose a website');
 const name=body.name===undefined?null:brandName(body.name),hasDomain='domain' in body,domain=hasDomain?brandDomain(body.domain):null,settings=body.settings===undefined?null:brandSettings(body.settings),provider=settings?.ai_provider??null,sql=getDb();
 const rows=process.env.ONBOARDING_SCHEMA_READY==='true'?await sql`
 WITH previous AS MATERIALIZED(SELECT id,domain FROM sites WHERE id=${body.id} AND owner_id=${session.user.id} FOR UPDATE),changed AS(
 UPDATE sites s SET name=COALESCE(${name},s.name),domain=CASE WHEN ${hasDomain} THEN ${domain}::text ELSE s.domain END,
 settings=(CASE WHEN ${provider}::text IS NOT NULL AND ${provider}::text<>COALESCE(s.settings->>'ai_provider','deepseek') THEN s.settings-'model_connection_id' ELSE s.settings END)||COALESCE(${settings?JSON.stringify(settings):null}::jsonb,'{}'::jsonb)
 FROM previous p WHERE s.id=p.id AND s.owner_id=${session.user.id} RETURNING s.*,s.domain IS DISTINCT FROM p.domain AS domain_changed),cleared AS(
 UPDATE brand_onboarding o SET authorization_declared_at=NULL,public_audit=NULL,installation_check=NULL,operator_acceptance=NULL,updated_at=now() FROM changed c WHERE o.site_id=c.id AND c.domain_changed RETURNING o.site_id)
 SELECT * FROM changed`:await sql`
 UPDATE sites SET name=COALESCE(${name},name),domain=CASE WHEN ${hasDomain} THEN ${domain}::text ELSE domain END,
 settings=(CASE WHEN ${provider}::text IS NOT NULL AND ${provider}::text<>COALESCE(settings->>'ai_provider','deepseek') THEN settings-'model_connection_id' ELSE settings END)||COALESCE(${settings?JSON.stringify(settings):null}::jsonb,'{}'::jsonb)
 WHERE id=${body.id} AND owner_id=${session.user.id} RETURNING *`;
 if(!rows.length)throw new HttpBodyError('Website not found',404);
 const {domain_changed:_changed,...site}=rows[0];void _changed;return Response.json({site},{headers});
}catch(e){return failure(e);}}
