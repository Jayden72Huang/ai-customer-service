import { createHash } from "node:crypto";
import { isUuid } from "@/shared/security/identifiers";
import { resolvePilotSource, type PilotSource } from "./pilot-source";
export class OnboardingError extends Error { constructor(message: string, readonly status=400){super(message);this.name="OnboardingError";} }
export interface PilotInput { requestId:string; name:string; email:string; website:string; market:string; need:string; consultationVolume:string; contactConsent:true; source:PilotSource }
export interface PilotReceipt { reference:string; status:"received"; createdAt:string; replayed:boolean }
export function pilotInput(raw:unknown, requestId:unknown):PilotInput {
 if(!isUuid(requestId)||!raw||typeof raw!=="object"||Array.isArray(raw))throw new OnboardingError("Please refresh the form and try again.");
 const r=raw as Record<string,unknown>;
 const clean=(key:string,min:number,max:number)=>{const v=r[key];if(typeof v!=="string"||v.trim().length<min||v.length>max||/[\u0000-\u001f]/.test(v))throw new OnboardingError(`Please check ${key}.`);return v.trim();};
 const name=clean("name",1,100),email=clean("email",3,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new OnboardingError("Please enter a valid email address.");
 let url:URL;try{url=new URL(clean("website",8,500));}catch{throw new OnboardingError("Please enter the full HTTPS website address.");}
 if(url.protocol!=="https:"||url.username||url.password||url.port||!url.hostname.includes(".")||/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.)/i.test(url.hostname)||url.hostname.endsWith(".local")||url.hostname.startsWith("["))throw new OnboardingError("Use a public HTTPS brand website, without credentials or a custom port.");
 // Intake only; this URL is not fetched. Query/hash may contain customer data and are discarded.
 const website=url.origin+url.pathname;
 const market=clean("market",2,80),need=clean("need",8,1800),consultationVolume=clean("consultationVolume",1,80);
 if(!["unknown","0-20","21-100","100+"].includes(consultationVolume))throw new OnboardingError("Choose a recent consultation range.");
 if(r.contactConsent!==true)throw new OnboardingError("Please allow us to contact you about this request.");
 if(typeof r.company_website==="string"&&r.company_website)throw new OnboardingError("Please try again later.",429);
 const source=resolvePilotSource(r.source);
 return {requestId:requestId.toLowerCase(),name,email,website,market,need,consultationVolume,contactConsent:true,source};
}
export function requestFingerprint(value:PilotInput){return createHash("sha256").update(JSON.stringify(value)).digest("hex");}
