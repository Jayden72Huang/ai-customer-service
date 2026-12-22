import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {request} from 'node:https';
export class PublicFetchError extends Error{constructor(message:string){super(message);this.name='PublicFetchError';}}
export interface PublicPage {url:string;status:number;body:string;bytes:number;fetchedAt:string}
interface Address {address:string;family:number}
interface PageResponse {status:number;body:string;location?:string;contentType:string}
export function isPublicAddress(address:string){
 const family=isIP(address);
 if(family===4){const [a,b,c]=address.split('.').map(Number);return !(a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===168||b===0&&(c===0||c===2)||b===88&&c===99))||(a===198&&(b===18||b===19||b===51&&c===100))||(a===203&&b===0&&c===113));}
 if(family===6){const value=address.toLowerCase(),groups=value.split(':'),first=parseInt(groups[0],16),second=parseInt(groups[1]||'0',16);return /^[23][0-9a-f]{3}:/.test(value)&&!(first===0x2001&&(second<0x200||second===0xdb8))&&first!==0x2002;}
 return false;
}
function publicUrl(value:string){let url:URL;try{url=new URL(value);}catch{throw new PublicFetchError('Enter a valid public HTTPS URL');}if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443')||isIP(url.hostname)||!url.hostname.includes('.')||/\.(local|localhost|internal|invalid|test|example)$/i.test(url.hostname))throw new PublicFetchError('Only public HTTPS websites on the standard port can be checked');url.hash='';url.search='';return url;}
async function readPinned(url:URL,address:Address,timeout:number):Promise<PageResponse>{return new Promise((resolve,reject)=>{
 const req=request({protocol:'https:',hostname:address.address,family:address.family,port:443,path:url.pathname,servername:url.hostname,method:'GET',agent:false,headers:{Host:url.hostname,Accept:'text/html,application/xhtml+xml','Accept-Encoding':'identity','User-Agent':'BrandSupportReview/1.0'}},res=>{
  const status=res.statusCode||502;
  if([301,302,303,307,308].includes(status)){const location=res.headers.location;res.destroy();resolve({status,body:'',location,contentType:''});return;}
  const contentType=String(res.headers['content-type']||'');if(!/^(text\/html|application\/xhtml\+xml)/i.test(contentType)){res.destroy();reject(new PublicFetchError('The URL did not return an HTML page'));return;}
  if(res.headers['content-encoding']&&res.headers['content-encoding']!=='identity'){res.destroy();reject(new PublicFetchError('The server returned an unsupported compressed response'));return;}
  let size=0;const chunks:Buffer[]=[];res.on('data',(part:Buffer)=>{size+=part.length;if(size>1024*1024){req.destroy(new PublicFetchError('The public page exceeds the 1 MB review limit'));return;}chunks.push(Buffer.from(part));});res.on('end',()=>resolve({status,body:Buffer.concat(chunks).toString('utf8'),contentType}));res.on('error',reject);
 });const timer=setTimeout(()=>req.destroy(new PublicFetchError('The public page check timed out')),timeout);req.on('close',()=>clearTimeout(timer));req.on('error',reject);req.end();
});}
export function createPublicHtmlFetcher({resolveHost=async(host:string)=>lookup(host,{all:true,verbatim:true}),read=readPinned}:{resolveHost?:(host:string)=>Promise<Address[]>;read?:(url:URL,address:Address,timeout:number)=>Promise<PageResponse>}={}){
 return async(value:string):Promise<PublicPage>=>{const deadline=Date.now()+12000;let url=publicUrl(value);
  for(let hop=0;hop<4;hop++){
   const remaining=deadline-Date.now();if(remaining<=0)throw new PublicFetchError('The public page check timed out');let timer:ReturnType<typeof setTimeout>|undefined;
   let addresses:Address[];try{addresses=await Promise.race([resolveHost(url.hostname),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new PublicFetchError('Website DNS lookup timed out')),remaining);})]);}finally{clearTimeout(timer);}
   if(!addresses.length||addresses.some(a=>!isPublicAddress(a.address)))throw new PublicFetchError('The website resolves to a private, local or reserved network');
   const page=await read(url,addresses.find(a=>a.family===4)||addresses[0],Math.max(1,deadline-Date.now()));
   if([301,302,303,307,308].includes(page.status)){if(!page.location)throw new PublicFetchError('Website redirect has no destination');url=publicUrl(new URL(page.location,url).toString());continue;}
   if(page.status!==200)throw new PublicFetchError('The public page could not be read successfully');const bytes=Buffer.byteLength(page.body);if(bytes>1024*1024)throw new PublicFetchError('The public page exceeds the 1 MB review limit');return {url:url.toString(),status:page.status,body:page.body,bytes,fetchedAt:new Date().toISOString()};
  }
  throw new PublicFetchError('Too many website redirects');
 };
}
export const fetchPublicHtml=createPublicHtmlFetcher();
