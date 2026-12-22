import {isIP} from 'node:net';
import {HttpBodyError} from '@/shared/http/body';
export function brandName(value:unknown){if(typeof value!=='string'||!value.trim()||value.length>120||/[\u0000-\u001f]/.test(value))throw new HttpBodyError('Use a brand name of 1–120 characters');return value.trim();}
export function brandDomain(value:unknown):string|null{
 if(value===null||value==='')return null;
 if(typeof value!=='string'||value.length>500||/[\s\u0000-\u001f]/.test(value))throw new HttpBodyError('Use a valid public website hostname');
 let url:URL;try{url=new URL(value.includes('://')?value:'https://'+value);}catch{throw new HttpBodyError('Use a valid public website hostname');}
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/'||url.port)throw new HttpBodyError('Use an HTTPS hostname without a path, query, credentials or custom port');
 if(isIP(url.hostname)||!url.hostname.includes('.')||url.hostname==='localhost'||/\.(local|localhost|internal|invalid|test)$/i.test(url.hostname))throw new HttpBodyError('Use a public brand website hostname');
 return url.hostname;
}
export function brandSettings(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new HttpBodyError('Unsupported site settings');
 const settings=value as Record<string,unknown>,allowed=['ai_provider','chat_style','widget_color','widget_position','welcome_message','escalation_email','escalation_phone','auto_detect_language','max_messages_per_hour','quick_links'];
 if(Object.keys(settings).some(key=>!allowed.includes(key))||JSON.stringify(settings).length>12000)throw new HttpBodyError('Unsupported site settings');
 for(const [key,options] of [['ai_provider',['deepseek','anthropic']],['chat_style',['professional','product','minimal','warm','playful','brand']],['widget_position',['bottom-right','bottom-left']]] as const)if(key in settings&&!options.includes(settings[key] as never))throw new HttpBodyError('Unsupported '+key);
 if('widget_color' in settings&&(typeof settings.widget_color!=='string'||!/^#[0-9a-f]{6}$/i.test(settings.widget_color)))throw new HttpBodyError('Use a six-digit hex widget color');
 for(const [key,max] of [['welcome_message',1000],['escalation_email',254],['escalation_phone',80]] as const)if(key in settings&&(typeof settings[key]!=='string'||settings[key].length>max||/[\u0000-\u001f]/.test(settings[key])))throw new HttpBodyError('Invalid '+key);
 if(settings.escalation_email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(settings.escalation_email)))throw new HttpBodyError('Use a valid contact email');
 if('auto_detect_language' in settings&&typeof settings.auto_detect_language!=='boolean')throw new HttpBodyError('Language detection must be true or false');
 if('max_messages_per_hour' in settings&&(!Number.isSafeInteger(settings.max_messages_per_hour)||Number(settings.max_messages_per_hour)<1||Number(settings.max_messages_per_hour)>1000))throw new HttpBodyError('Use a message limit of 1–1000 per hour');
 if('quick_links' in settings){
  if(!Array.isArray(settings.quick_links)||settings.quick_links.length>8)throw new HttpBodyError('Use at most eight quick links');
  for(const link of settings.quick_links){if(!link||typeof link!=='object'||typeof link.label!=='string'||!link.label.trim()||link.label.length>80||typeof link.url!=='string'||link.url.length>2000||link.icon!==undefined&&(typeof link.icon!=='string'||link.icon.length>24))throw new HttpBodyError('Invalid quick link');try{const url=new URL(link.url);if(url.protocol!=='https:'||url.username||url.password)throw Error();}catch{throw new HttpBodyError('Quick links must use public HTTPS URLs');}}
 }
 return settings;
}
