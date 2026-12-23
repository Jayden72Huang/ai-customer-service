import {randomUUID,createHash} from 'node:crypto';
import {getDb} from '@/core/database';
import {auth} from '@/core/auth/server';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {isUuid} from '@/shared/security/identifiers';
import {readJsonBody as integrationBody,HttpBodyError} from '@/shared/http/body';
import {encryptionConfigured,sealModelKey} from './secrets';
import {ModelConnectionError,supportedModels,type ModelProvider,type ModelConnection} from '../contracts';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Cookie'};
const meta=(row:Record<string,unknown>)=>({id:row.id,site_id:row.site_id,name:row.name,provider:row.provider,model:row.model,hint:"",created_at:row.created_at,revoked_at:row.revoked_at}) as ModelConnection;
async function owner(site:unknown){const session=await auth();if(!session?.user?.id)throw new ModelConnectionError('Sign in to manage model connections',401);if(!isUuid(site))throw new ModelConnectionError('Choose a website');if(process.env.MODEL_CONNECTIONS_READY!=='true')throw new ModelConnectionError('Model connections are not configured yet',503);const rows=await getDb()`SELECT id,settings FROM sites WHERE id=${site} AND owner_id=${session.user.id}`;if(!rows.length)throw new ModelConnectionError('Website not found',404);return {ownerId:session.user.id,site:String(site).toLowerCase(),settings:rows[0].settings as Record<string,unknown>};}
function failure(error:unknown){const db=error as {code?:string;message?:string};const known=error instanceof HttpBodyError?new ModelConnectionError(error.message,error.status):error instanceof ModelConnectionError?error:db?.code==='P0409'||db?.code==='P0404'?new ModelConnectionError('Model action rejected. Check the active version before revoking a connection.',Number(db.code.slice(2))):new ModelConnectionError('Model connection could not be saved. Please try again.',503);return Response.json({error:known.message},{status:known.status,headers});}

export async function GET(request:Request){try{const ctx=await owner(new URL(request.url).searchParams.get('site_id'));const rows=await getDb()`SELECT id,site_id,name,provider,model,hint,created_at,revoked_at FROM model_connections WHERE site_id=${ctx.site} AND owner_id=${ctx.ownerId} ORDER BY created_at DESC LIMIT 30`;return Response.json({connections:rows.map(meta),selected:ctx.settings.model_connection_id||null,writable:encryptionConfigured()},{headers});}catch(e){return failure(e);}}
export async function POST(request:Request){try{
 if(!sameApplicationOrigin(request,true))throw new ModelConnectionError('Invalid request origin',403);const value=await integrationBody(request);if(!value||typeof value!=='object'||Array.isArray(value))throw new ModelConnectionError('Invalid request');const body=value as Record<string,unknown>,ctx=await owner(body.site_id);
 if(body.action==='select'){
  if(!isUuid(body.connection_id))throw new ModelConnectionError('Choose a model connection');const rows=await getDb()`UPDATE sites s SET settings=s.settings || jsonb_build_object('model_connection_id',c.id::text,'ai_provider',c.provider) FROM model_connections c WHERE s.id=${ctx.site} AND s.owner_id=${ctx.ownerId} AND c.site_id=s.id AND c.owner_id=s.owner_id AND c.id=${body.connection_id} AND c.revoked_at IS NULL RETURNING c.id`;if(!rows.length)throw new ModelConnectionError('Connection not found',404);return Response.json({selected:rows[0].id},{headers});
 }
 if(body.action==='revoke'){
  if(!isUuid(body.connection_id))throw new ModelConnectionError('Choose a model connection');
  const rows=await getDb()`SELECT revoke_brand_model(${ctx.ownerId}::uuid,${ctx.site}::uuid,${body.connection_id}::uuid) AS id`;
  if(!rows.length)throw new ModelConnectionError('Connection is not available for revocation. Switch and approve an active version using another connection first.',409);return Response.json({revoked:rows[0].id},{headers});
 }
 // Creating a connection carries a secret. Only an authenticated owner service
 // should submit it. Fetch Metadata is defense in depth, not an auth mechanism.
 if(body.action==='create' && (request.headers.has('sec-fetch-mode') || request.headers.has('sec-fetch-site')))
   throw new ModelConnectionError('Provision credentials through the enterprise server.',403);
 if(body.action!=='create')throw new ModelConnectionError('Unsupported operation');if(!encryptionConfigured())throw new ModelConnectionError('Model secret encryption is not configured',503);
 const provider=String(body.provider) as ModelProvider,model=String(body.model);if(!Object.hasOwn(supportedModels,provider)||!(supportedModels[provider] as readonly string[]).includes(model))throw new ModelConnectionError('Choose a supported provider and model');if(typeof body.name!=='string'||!body.name.trim()||body.name.length>80)throw new ModelConnectionError('Use a connection name of 1–80 characters');if(typeof body.key!=='string'||body.key.length<12||body.key.length>512||/\s/.test(body.key))throw new ModelConnectionError('Check the API key');if(body.name.includes(body.key)||/sk-[a-z0-9_-]{10,}/i.test(body.name))throw new ModelConnectionError('Use a descriptive name without credentials');const issuance=request.headers.get('idempotency-key');if(!isUuid(issuance))throw new ModelConnectionError('Refresh and try again');
 const hash=createHash('sha256').update(JSON.stringify({site:ctx.site,name:body.name.trim(),provider,model,key:body.key})).digest('hex');const prior=await getDb()`SELECT id,site_id,name,provider,model,created_at,revoked_at,request_hash FROM model_connections WHERE owner_id=${ctx.ownerId} AND issuance_id=${issuance}`;if(prior.length){if(prior[0].request_hash!==hash)throw new ModelConnectionError('This request was already used',409);return Response.json({connection:meta(prior[0]),replayed:true},{headers});}
 const id=randomUUID(),encrypted=sealModelKey(body.key,`${ctx.site}:${id}:${provider}`),hint="";
 const rows=await getDb()`WITH allowed AS(SELECT id,owner_id FROM sites WHERE id=${ctx.site} AND owner_id=${ctx.ownerId} AND (SELECT count(*) FROM model_connections WHERE site_id=${ctx.site} AND revoked_at IS NULL)<10), saved AS(INSERT INTO model_connections(id,site_id,owner_id,issuance_id,request_hash,name,provider,model,encrypted_secret,hint) SELECT ${id},id,owner_id,${issuance},${hash},${body.name.trim()},${provider},${model},${encrypted},${hint} FROM allowed RETURNING *), selected AS(UPDATE sites s SET settings=s.settings || jsonb_build_object('model_connection_id',c.id::text,'ai_provider',c.provider) FROM saved c WHERE s.id=c.site_id AND s.owner_id=c.owner_id RETURNING s.id) SELECT c.* FROM saved c WHERE c.site_id IN(SELECT id FROM selected)`;
 if(!rows.length)throw new ModelConnectionError('Revoke unused connections before adding more',429);
 return Response.json({connection:meta(rows[0]),replayed:false},{status:201,headers});
 }catch(e){return failure(e);}}
