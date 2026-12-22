export class HttpBodyError extends Error{constructor(message:string,readonly status=400){super(message);this.name='HttpBodyError';}}
export async function readJsonBody(request:Request,maxBytes=4096):Promise<unknown>{
 if(Number(request.headers.get('content-length')||0)>maxBytes)throw new HttpBodyError('Request is too large',413);
 const reader=request.body?.getReader(),chunks:Uint8Array[]=[];let size=0;
 if(reader){try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>maxBytes){await reader.cancel();throw new HttpBodyError('Request is too large',413);}chunks.push(part.value);}}finally{reader.releaseLock();}}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new HttpBodyError('Invalid request JSON');}
}
