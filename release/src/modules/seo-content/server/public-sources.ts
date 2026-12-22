import {getDb} from '@/core/database';
import {isUuid} from '@/shared/security/identifiers';
import type {KnowledgeBundle} from '@/modules/knowledge/versions/contracts';

export class ContentSourceError extends Error {constructor(message:string,readonly status=409){super(message);}}
export interface PublicSelection {versionId:string;itemIds:string[];}
export interface PublicSources {
 siteName:string;versionId:string;versionChecksum:string;itemIds:string[];context:string;
 humanSources:{id:string;checksum:string}[];expiresAt:string|null;
}
export function publicSelection(input:Record<string,unknown>):PublicSelection {
 if(input.confirm_public_sources!==true||!isUuid(input.knowledge_version_id)||!Array.isArray(input.public_source_ids)||input.public_source_ids.length<1||input.public_source_ids.length>10||!input.public_source_ids.every(isUuid))
  throw new ContentSourceError('Select 1–10 sources from the active knowledge version and explicitly confirm they may be used for an unpublished public-content draft. Required: knowledge_version_id, public_source_ids, confirm_public_sources:true.');
 const ids=(input.public_source_ids as string[]).map(id=>id.toLowerCase());
 if(new Set(ids).size!==ids.length)throw new ContentSourceError('Choose unique public source IDs',400);
 return {versionId:input.knowledge_version_id.toLowerCase(),itemIds:ids};
}
/** Public draft authorization is distinct from knowledge activation and never inferred from RAG retrieval. */
export async function resolvePublicSources(actor:string,site:string,selection:PublicSelection,now=new Date()):Promise<PublicSources> {
 if(process.env.KNOWLEDGE_WORKFLOW_READY!=='true')throw new ContentSourceError('Versioned knowledge is required before selecting public draft sources',503);
 if(process.env.SUPPORT_OPERATIONS_READY!=='true')throw new ContentSourceError('Public human-source permission checks are not configured',503);
 const rows=await getDb()`SELECT s.name,v.id,v.checksum,v.payload FROM sites s JOIN knowledge_channels c ON c.site_id=s.id JOIN knowledge_versions v ON v.id=c.active_version_id AND v.site_id=s.id WHERE s.id=${site} AND s.owner_id=${actor} AND v.id=${selection.versionId}`;
 const version=rows[0] as unknown as {name:string;id:string;checksum:string;payload:KnowledgeBundle}|undefined;
 if(!version)throw new ContentSourceError('The selected knowledge version is not active for this website. Read the current version and select sources again.');
 const selected=selection.itemIds.map(id=>version.payload.items.find(item=>item.id.toLowerCase()===id));
 const humanIds:string[]=[];let expiresAt:string|null=null;
 for(const item of selected){
  if(!item||!item.enabled||item.source.confirmed!==true||item.source.kind==='legacy'||(item.source.expires_at&&(!Number.isFinite(Date.parse(item.source.expires_at))||Date.parse(item.source.expires_at)<=now.getTime())))throw new ContentSourceError('Every selected source must be enabled, fact-confirmed and unexpired in the active version.');
  if(item.source.expires_at&&(!expiresAt||Date.parse(item.source.expires_at)<Date.parse(expiresAt)))expiresAt=item.source.expires_at;
  // Only a source linked to the original confirmed human reply can carry its public reuse permission.
  if(item.source.kind==='human_resolution'){
   const reference=/^human_resolution:([0-9a-f-]{36})(?: · |$)/i.exec(item.source.reference)?.[1];
   if(!isUuid(reference))throw new ContentSourceError('A human reply source has no verifiable public-reuse reference.');humanIds.push(reference.toLowerCase());
  }
 }
 let humanSources:{id:string;checksum:string}[]=[];
 if(humanIds.length){
  const unique=[...new Set(humanIds)];
  humanSources=await getDb()`SELECT r.id,r.checksum FROM support_resolution_sources r JOIN sites s ON s.id=r.site_id WHERE r.site_id=${site} AND s.owner_id=${actor} AND r.confirmed_by=${actor} AND r.public_allowed=true AND r.id IN(SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(unique)}::jsonb))` as unknown as typeof humanSources;
  if(humanSources.length!==unique.length)throw new ContentSourceError('A selected human reply is private, missing, or not confirmed by this website owner. It cannot be used for public content.');
 }
 const context=JSON.stringify(selected.map(item=>({item_id:item!.id,title:item!.title,content:item!.content,source_kind:item!.source.kind})));
 if(context.length>24000)throw new ContentSourceError('Selected public sources exceed the draft context limit; select fewer or shorter sources.',413);
 return {siteName:version.name,versionId:version.id,versionChecksum:version.checksum,itemIds:selection.itemIds,context,humanSources,expiresAt};
}
