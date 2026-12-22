import {auth} from '@/core/auth/server';
import {getDb} from '@/core/database';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {identifier,KnowledgeError} from '../versions/contracts';
import {sourceFile,KnowledgeSourceError} from '../source-input';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Cookie'};
/** Legacy URL retained, but uploads are previews and never overwrite published knowledge. */
export async function POST(request:Request){
 try{
  const session=await auth();if(!session?.user?.id)throw new KnowledgeError('Sign in to read brand sources',401);
  if(!sameApplicationOrigin(request,true))throw new KnowledgeError('Invalid request origin',403);
  if(Number(request.headers.get('content-length')||0)>160000)throw new KnowledgeSourceError('File exceeds the 128 KB import limit',413);
  const parts:Uint8Array[]=[];let size=0;const reader=request.body?.getReader();
  if(reader)try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>160000){await reader.cancel();throw new KnowledgeSourceError('File exceeds the 128 KB import limit',413);}parts.push(part.value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
  let form:FormData;try{form=await new Response(bytes,{headers:{'content-type':request.headers.get('content-type')||''}}).formData();}catch{throw new KnowledgeSourceError('Use a valid multipart file upload');}
  const site=identifier(form.get('site_id')),file=form.get('file');
  const owned=await getDb()`SELECT id FROM sites WHERE id=${site} AND owner_id=${session.user.id}`;if(!owned.length)throw new KnowledgeError('Website not found',404);
  if(!file||typeof file==='string')throw new KnowledgeSourceError('Choose an MD or TXT source file');
  if(file.size>128000)throw new KnowledgeSourceError('File exceeds the 128 KB import limit',413);
  const source=sourceFile(file.name,await file.text());
  return Response.json({preview_only:true,persisted:false,source,message:'Review the source and submit a knowledge revision to save it. Live answers have not changed.'},{headers});
 }catch(error){const known=error instanceof KnowledgeError||error instanceof KnowledgeSourceError;return Response.json({error:known?error.message:'The source file could not be read'},{status:known?error.status:503,headers});}
}
