import {isUuid} from '@/shared/security/identifiers';
export class OperationsError extends Error{constructor(message:string,readonly status=400){super(message);this.name='OperationsError';}}
export interface ConfirmedSource{id:string;site_id:string;question:string;answer:string;reference:string;public_allowed:boolean;checksum:string;lease_id:string;}
export interface NotificationJob{id:string;site_id:string;lease_id:string;attempts:number;envelope:{from:string;to:string;app_url:string;kind:string;payload:Record<string,unknown>};}
export interface DeliveryResult{state:'accepted'|'retry'|'failed'|'blocked';provider_id?:string;error?:string;}
export type DigestPeriod='daily'|'weekly';
export interface DigestQuery{period:DigestPeriod;limit:number;before:string|null;}
export interface DigestSummary{id:string;kind:'daily_digest'|'weekly_digest';window_start:string;window_end:string;created_at:string;checksum:string;}
export interface DigestPage{site_id:string;period:DigestPeriod;digests:DigestSummary[];next_cursor:string|null;}
export function digestQuery(params:URLSearchParams):DigestQuery{
 const period=params.get('period')||'daily',rawLimit=params.get('limit')||'10',before=params.get('before');
 if(!['daily','weekly'].includes(period)||!/^\d{1,2}$/.test(rawLimit)||Number(rawLimit)<1||Number(rawLimit)>50)throw new OperationsError('Choose daily or weekly digests and a limit of 1–50');
 if(before&&!isUuid(before))throw new OperationsError('Invalid digest cursor');
 return {period:period as DigestPeriod,limit:Number(rawLimit),before:before||null};
}
export function boundedText(value:unknown,label:string,min:number,max:number){if(typeof value!=='string'||value.trim().length<min||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))throw new OperationsError('Invalid '+label);return value.trim();}
export function canonicalQuestion(value:string){return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');}
/** Minimize the external drafting input. This is not a guarantee of complete anonymization. */
export function redactDraftInput(value:string){return value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email removed]').replace(/\b(?:\+?\d[\d ()-]{7,}\d)\b/g,'[number removed]').replace(/\b(?:order|ticket|account)[\s#:_-]*(?:id[\s#:_-]*)?[A-Z0-9-]{5,}\b/gi,'[case reference removed]');}
