export function escapeWidgetText(value:unknown):string{return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
export function widgetLink(value:unknown):string|null{if(typeof value!=='string')return null;try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.toString():null;}catch{return null;}}
/** Network chunks do not align with JSON frames or UTF-8 characters. */
export class WidgetAnswerDecoder{
 private decoder=new TextDecoder();private pending='';private size=0;
 push(bytes:Uint8Array):string{this.size+=bytes.length;if(this.size>1024*1024)throw Error('The assistant response exceeded its limit');return this.read(this.decoder.decode(bytes,{stream:true}),false);}
 finish():string{return this.read(this.decoder.decode(),true);}
 private read(value:string,final:boolean){this.pending+=value;const lines=this.pending.split('\n');this.pending=final?'':lines.pop()||'';let text='';for(const raw of lines){const line=raw.replace(/\r$/,'');if(!line||!line.startsWith('0:'))continue;const part:unknown=JSON.parse(line.slice(2));if(typeof part!=='string')throw Error('Invalid assistant text frame');text+=part;}return text;}
}

export function widgetFailureMessage(status:number,code?:string):string{
 if(code==='model_balance')return "The brand's AI account has insufficient balance. Please contact the brand directly.";
 if(code==='model_auth'||code==='model_missing'||code==='model_mismatch')return "The brand's AI connection needs attention. Please contact the brand directly.";
 if(code==='model_rate')return "The AI provider is busy. Please try again later.";
 if(code==='model_timeout')return "The AI provider timed out. Please try again later.";
 if(status===429)return 'This assistant has reached its hourly message limit. Please try later or contact the brand team.';
 if(status===413||status===400)return 'Please shorten your message to 2,000 characters and try again.';
 return "Sorry, the assistant is temporarily unavailable. You can still receive human replies in this conversation.";
}
