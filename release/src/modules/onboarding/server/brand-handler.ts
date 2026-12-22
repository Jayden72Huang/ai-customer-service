import {publicFindings} from "../diagnostic";
import type {BrandOnboardingState} from "../client-contracts";
import {auth} from '@/core/auth/server';
import {getDb} from '@/core/database';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {isUuid} from '@/shared/security/identifiers';
import {readJsonBody as integrationBody,HttpBodyError} from '@/shared/http/body';
import {fetchPublicHtml,PublicFetchError} from '@/core/network/public-html';
import {getAppOrigin} from '@/core/config/app';
import {OnboardingError} from '../contracts';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Cookie'};
export async function onboardingState(owner:string,site:string):Promise<BrandOnboardingState>{
 const rows=await getDb()`SELECT s.id,s.name,s.domain,s.api_key,o.market,o.objective,o.authorization_declared_at,o.public_audit,o.installation_check,o.operator_acceptance,
 k.active_version_id,k.revision,
 COALESCE((SELECT jsonb_array_length(v.payload->'items') FROM knowledge_versions v WHERE v.id=k.active_version_id),0) AS knowledge_count,
 EXISTS(SELECT 1 FROM knowledge_evaluations e WHERE e.site_id=s.id AND e.version_id=k.active_version_id AND e.state='passed') AS active_evaluation_passed,
 (SELECT count(*)::int FROM conversations c WHERE c.site_id=s.id AND EXISTS(SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.role='assistant' AND length(m.content)>0)) AS conversation_records
 FROM sites s LEFT JOIN brand_onboarding o ON o.site_id=s.id AND o.owner_id=s.owner_id LEFT JOIN knowledge_channels k ON k.site_id=s.id WHERE s.id=${site} AND s.owner_id=${owner}`;
 if(!rows.length)throw new OnboardingError('Website not found',404);const row=rows[0] as Omit<BrandOnboardingState,"measurement"|"domain_ownership">;return {...row,measurement:{traffic:'unmeasured',search:'unmeasured',human_delivery:'operator_confirmation_required'},domain_ownership:'not_automatically_verified'};
}
async function context(site:unknown){const session=await auth();if(!session?.user?.id)throw new OnboardingError('Sign in to manage brand onboarding',401);if(!isUuid(site))throw new OnboardingError('Choose a website');if(process.env.ONBOARDING_SCHEMA_READY!=='true')throw new OnboardingError('Brand onboarding is not configured yet',503);return {owner:session.user.id,site,state:await onboardingState(session.user.id,site)};}
function fail(error:unknown){const known=error instanceof OnboardingError||error instanceof PublicFetchError||error instanceof HttpBodyError;return Response.json({error:known?error.message:'Brand onboarding could not be updated. Please try again.'},{status:error instanceof OnboardingError||error instanceof HttpBodyError?error.status:error instanceof PublicFetchError?422:503,headers});}
function siteUrl(domain:unknown,provided:unknown){if(typeof domain!=='string'||!domain.trim())throw new OnboardingError('Configure the brand website domain first');let base:URL,url:URL;try{base=new URL(domain.includes('://')?domain:'https://'+domain);url=provided?new URL(String(provided)):base;}catch{throw new OnboardingError('Enter the brand website HTTPS URL');}if(url.hostname!==base.hostname||url.username||url.password)throw new OnboardingError('Only the current brand hostname can be checked',403);return url.toString();}
function attribute(tag:string,name:string){return tag.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*["\\\']([^"\\\']*)["\\\']','i'))?.[1]||'';}
export async function GET(request:Request){try{const ctx=await context(new URL(request.url).searchParams.get('site_id'));return Response.json(ctx.state,{headers});}catch(e){return fail(e);}}
export async function POST(request:Request){try{
 if(!sameApplicationOrigin(request,true))throw new OnboardingError('Invalid request origin',403);const raw=await integrationBody(request);if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new OnboardingError('Invalid onboarding request');const body=raw as Record<string,unknown>,ctx=await context(body.site_id);let fields:Record<string,unknown>={};
 if(body.action==='goals'){
  if(typeof body.market!=='string'||body.market.trim().length<2||body.market.length>80||!['purchase','lead','support'].includes(String(body.objective)))throw new OnboardingError('Choose a market and service objective');
  fields={market:body.market.trim(),objective:body.objective};
 }else if(body.action==='authorization'){
  if(body.confirm_authorization!==true)throw new OnboardingError('Confirm that the brand authorized your operation');fields={authorization_declared_at:new Date().toISOString()};
 }else if(body.action==='audit'||body.action==='installation'){
  const page=await fetchPublicHtml(siteUrl(ctx.state.domain,body.url));
  if(body.action==='audit'){
   const title=page.body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1].replace(/<[^>]*>/g,'').trim().slice(0,300)||'';
   const metaTags=page.body.match(/<meta\b[^>]*>/gi)||[],links=page.body.match(/<link\b[^>]*>/gi)||[];
   const description=metaTags.find(t=>attribute(t,'name').toLowerCase()==='description');
   fields={public_audit:{url:page.url,status:page.status,bytes:page.bytes,checked_at:page.fetchedAt,title,description:description?attribute(description,'content').slice(0,500):'',h1_count:(page.body.match(/<h1(?:\s|>)/gi)||[]).length,canonical:links.find(t=>attribute(t,'rel').toLowerCase()==='canonical')?attribute(links.find(t=>attribute(t,'rel').toLowerCase()==='canonical')!,'href'):null,source:'bounded_public_html',limitations:['Public HTML only; no browser rendering or Core Web Vitals measurement','Traffic and GSC were not accessed','Parsing is a bounded source check, not a ranking score']}};
    const audit=fields.public_audit as BrandOnboardingState['public_audit'];if(audit)audit.findings=publicFindings(audit);
  }else{
   const tags=page.body.match(/<script\b[^>]*>/gi)||[];const matched=tags.some(tag=>{try{const src=new URL(attribute(tag,'src'),page.url);return src.origin===getAppOrigin()&&src.pathname==='/widget.js'&&attribute(tag,'data-api-key')===ctx.state.api_key;}catch{return false;}});
   fields={installation_check:{url:page.url,checked_at:page.fetchedAt,script_found:matched,source:'public_html_only',note:matched?'Matching public embed script found. Rendering, real answers, saved conversations and handoff delivery require separate checks.':'No matching service script and site key were found in this HTML. Client-side injection may require browser verification.'}};
  }
 }else if(body.action==='accept'){
  const confirmations=body.confirmations as Record<string,unknown>|undefined;
  if(!ctx.state.authorization_declared_at||!ctx.state.active_evaluation_passed||Number(ctx.state.knowledge_count)<1||Number(ctx.state.conversation_records)<1)throw new OnboardingError('Confirm authorization, activate evaluated knowledge and record a real test conversation before saving launch checks',409);
  if(!confirmations||!['widget_rendered','answer_received','conversation_saved','human_contact_delivered'].every(key=>confirmations[key]===true)||typeof body.evidence!=='string'||body.evidence.trim().length<8||body.evidence.length>1000)throw new OnboardingError('Confirm each acceptance check and record the evidence');
  fields={operator_acceptance:{confirmed_at:new Date().toISOString(),source:'operator_confirmation',confirmations:Object.fromEntries(['widget_rendered','answer_received','conversation_saved','human_contact_delivered'].map(key=>[key,true])),brand_domain:ctx.state.domain,evidence:body.evidence.trim(),knowledge_version:ctx.state.active_version_id}};
 }else throw new OnboardingError('Unsupported onboarding action');
 const written=await getDb()`INSERT INTO brand_onboarding(site_id,owner_id,market,objective,authorization_declared_at,public_audit,installation_check,operator_acceptance)
 SELECT s.id,s.owner_id,COALESCE(${fields.market??null},''),COALESCE(${fields.objective??null},''),${fields.authorization_declared_at??null}::timestamptz,${fields.public_audit?JSON.stringify(fields.public_audit):null}::jsonb,${fields.installation_check?JSON.stringify(fields.installation_check):null}::jsonb,${fields.operator_acceptance?JSON.stringify(fields.operator_acceptance):null}::jsonb FROM sites s WHERE s.id=${ctx.site} AND s.owner_id=${ctx.owner} AND s.domain IS NOT DISTINCT FROM ${ctx.state.domain}::text
 ON CONFLICT(site_id) DO UPDATE SET market=COALESCE(${fields.market??null},brand_onboarding.market),objective=COALESCE(${fields.objective??null},brand_onboarding.objective),authorization_declared_at=COALESCE(EXCLUDED.authorization_declared_at,brand_onboarding.authorization_declared_at),public_audit=COALESCE(EXCLUDED.public_audit,brand_onboarding.public_audit),installation_check=COALESCE(EXCLUDED.installation_check,brand_onboarding.installation_check),operator_acceptance=COALESCE(EXCLUDED.operator_acceptance,brand_onboarding.operator_acceptance),updated_at=now() WHERE brand_onboarding.owner_id=${ctx.owner} RETURNING site_id`;
 if(!written.length)throw new OnboardingError('Website domain changed; reload onboarding before saving checks',409);
 return Response.json(await onboardingState(ctx.owner,ctx.site),{headers});
 }catch(e){return fail(e);}}
