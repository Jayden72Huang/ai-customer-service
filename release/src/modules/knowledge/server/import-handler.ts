import {auth} from '@/core/auth/server';
import {getDb} from '@/core/database';
import {fetchPublicHtml,PublicFetchError} from '@/core/network/public-html';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {readJsonBody,HttpBodyError} from '@/shared/http/body';
import {identifier,KnowledgeError,object,text} from '../versions/contracts';
import {htmlSourceText,sourceText,KnowledgeSourceError} from '../source-input';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Cookie'};
/** Source preview only. The user explicitly submits a version proposal afterwards. */
export async function POST(request:Request){
 try{
  const session=await auth();if(!session?.user?.id)throw new KnowledgeError('Sign in to read brand sources',401);
  if(!sameApplicationOrigin(request,true))throw new KnowledgeError('Invalid request origin',403);
  const input=object(await readJsonBody(request,160000)),site=identifier(input.site_id);
  const owned=await getDb()`SELECT id FROM sites WHERE id=${site} AND owner_id=${session.user.id}`;
  if(!owned.length)throw new KnowledgeError('Website not found',404);
  if(typeof input.text==='string'){
   const content=sourceText(input.text),reference=text(input.reference,'Brand source reference',3,1000);
   return Response.json({preview_only:true,persisted:false,source:{content,reference,title:text(input.title||'Brand document','Source title',1,300)},message:'Source text is ready for review; no knowledge was saved or enabled.'},{headers});
  }
  const url=text(input.url,'Public brand source URL',10,2000),page=await fetchPublicHtml(url);
  const content=htmlSourceText(page.body);
  const title=(page.body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||new URL(page.url).hostname).replace(/<[^>]*>/g,'').trim().slice(0,300);
  return Response.json({preview_only:true,persisted:false,source:{title,content,reference:page.url},fetched_at:page.fetchedAt,message:'Check the extracted source and its scope before submitting a draft. No live knowledge changed.'},{headers});
 }catch(error){
  const known=error instanceof KnowledgeError||error instanceof KnowledgeSourceError||error instanceof HttpBodyError||error instanceof PublicFetchError;
  return Response.json({error:known?error.message:'The brand source could not be read. Paste an authorized text export instead.'},{status:error instanceof PublicFetchError?422:known?('status' in error?Number(error.status):400):503,headers});
 }
}
