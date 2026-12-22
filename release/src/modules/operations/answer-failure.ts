import {getDb} from '@/core/database';
import {isUuid} from '@/shared/security/identifiers';
/** IDs come only from the already authorized widget reservation, never arbitrary request fields. */
export async function recordAnswerFailure(conversationId:string|undefined){
 if(process.env.SUPPORT_OPERATIONS_READY!=='true'||!isUuid(conversationId))return;
 try{await getDb()`UPDATE conversations SET status='waiting_human',needs_human=true,priority='high',category='technical',metadata=COALESCE(metadata,'{}'::jsonb)||jsonb_build_object('support_failure','answer_generation_failed') WHERE id=${conversationId} AND status NOT IN ('resolved','closed')`;}catch{console.error('Support failure could not be queued; database operation failed');}
}
