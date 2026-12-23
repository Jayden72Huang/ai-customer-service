import {declinesHandoff} from "./classifier";
import {contactPolicy, maskContacts, receiptText, recordRequest} from "./visitor-privacy";
import {visitorOutput} from "./visitor-output";
import {TenantModelError} from "@/core/ai/tenant-model";
import {readJsonBody,HttpBodyError} from '@/shared/http/body';
import {isUuid} from '@/shared/security/identifiers';
import {ModelConnectionError} from '@/modules/models/contracts';
import {recordAnswerFailure} from '@/modules/operations/answer-failure';
import {KnowledgeError} from '@/modules/knowledge/versions/contracts';
import { NextRequest } from "next/server";
import { liveKnowledge } from "@/modules/knowledge/versions/runtime";
import { saveVersionedInteraction } from "@/modules/knowledge/versions/interaction";
import { getDb } from "@/lib/db";
import { chatStream } from "@/lib/ai";
import { classifyMessage, cleanAIResponse } from "@/lib/classifier";
import { triggerEscalation } from "@/lib/escalation";
import { scoreWithAI, scoreWithHeuristics } from "@/lib/quality-scorer";
import { isPremiumUser } from "@/lib/premium";
import { moderationRequired, moderatedHistory, scanWidgetText } from "./waffo-moderation";
import type { AIProvider, ChatStyle, KnowledgeEntry, Message, Conversation } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  let responseConversationId:string|undefined;
  let allowFailureHandoff=true;
  const publicHeaders={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'X-Conversation-Id, Retry-After','Cache-Control':'no-store'};
  try {
    const raw=await readJsonBody(req,16000);
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new HttpBodyError('Use a valid widget message');
    const {api_key,conversation_id,visitor_id,message:rawMessage,locale}=raw as Record<string,unknown>;
    if(typeof api_key!=='string'||!api_key||api_key.length>200||typeof rawMessage!=='string'||!rawMessage.trim()||rawMessage.length>2000||rawMessage.includes('\u0000')||typeof visitor_id!=='string'||!visitor_id.trim()||visitor_id.length>160||visitor_id.includes('\u0000')||(conversation_id!==null&&conversation_id!==undefined&&!isUuid(conversation_id))||(locale!==undefined&&(typeof locale!=='string'||locale.length>80)))throw new HttpBodyError('Use a valid widget, visitor identity and a message of 1–2000 characters');
    const contact=contactPolicy(rawMessage.trim());
    const message=contact.message;
    allowFailureHandoff=!declinesHandoff(message);
    if(!message || message.length>2000 || (!isUuid(visitor_id.replace(/^v_/,"")) && maskContacts(visitor_id)!==visitor_id) ||
       (typeof locale==="string" && !/^[a-z0-9_-]*$/i.test(locale))) throw new HttpBodyError("Invalid widget fields");

    const sql = getDb();

    // 1. Validate site by api_key
    const sites = await sql`
      SELECT * FROM sites WHERE api_key = ${api_key}
    `;

    if (sites.length === 0) {
      return Response.json({ error: "Invalid API key" }, { status: 401,headers:publicHeaders });
    }

    let site = sites[0];
    let settings = site.settings as {
      ai_provider: AIProvider;
      model_connection_id?:string;
      chat_style: ChatStyle;
      escalation_email: string;
      max_messages_per_hour: number;
    };

    // 2. Get or create conversation
    let convId = conversation_id;
    if (convId) {
      if (typeof convId !== "string" || typeof visitor_id !== "string" || !visitor_id) {
        return Response.json({ error: "Invalid conversation" }, { status: 400,headers:publicHeaders });
      }
      const owned = await sql`
        SELECT id FROM conversations
        WHERE id = ${convId} AND site_id = ${site.id} AND visitor_id = ${visitor_id}
      `;
      if (owned.length === 0) {
        return Response.json({ error: "Conversation not found" }, { status: 404,headers:publicHeaders });
      }
    }
    if(process.env.CHAT_LIMITS_READY!=='true')throw new ModelConnectionError('Widget request limits are not configured',503);
    const reserved=await sql`SELECT accept_widget_message(${site.id}::uuid,${api_key},${convId??null}::uuid,${visitor_id},${message}) AS result`.catch(error=>{const code=(error as {code?:string}).code;if(code==='P0401')throw new HttpBodyError('Invalid widget identifier',401);if(code==='P0404')throw new HttpBodyError('Conversation not found',404);if(code==='P0400')throw new HttpBodyError('Use a valid widget message');throw new ModelConnectionError('Widget request limits are unavailable',503);});
    const reservation=reserved[0]?.result as {accepted:boolean;retry_after?:number;conversation_id?:string;message_id?:string;site?:typeof site}|undefined;
    if(!reservation)throw new ModelConnectionError('Widget request could not be reserved',503);
    if(!reservation.accepted)return Response.json({error:'The assistant has reached its hourly message limit. Please try again later or contact the brand team.'},{status:429,headers:{...publicHeaders,'Retry-After':String(reservation.retry_after||3600),...(convId?{'X-Conversation-Id':String(convId)}:{})}});
    convId=reservation.conversation_id;
    if(!convId||!reservation.site)throw new ModelConnectionError('Widget request could not be reserved',503);
    site=reservation.site;settings=site.settings as typeof settings;
    responseConversationId=convId;
    const moderate=moderationRequired();
    const messageId=reservation.message_id;
    const moderationResponse = (action: string) => Response.json({
      error: action === "block"
        ? "The message could not be answered under our acceptable use policy."
        : "The assistant could not verify this response. You can contact the brand for help.",
    }, { status: action === "block" ? 422 : 503, headers: { ...publicHeaders, "X-Conversation-Id": convId } });
    const language=typeof locale === "string" ? locale : undefined;
    if (moderate) {
      if (!isUuid(messageId)) throw new ModelConnectionError("Widget moderation requires a reserved message ID", 503);
      const action=await scanWidgetText(messageId, "input", message, language, req.signal);
      if (action !== "allow") return moderationResponse(action);
    }
    if(!isUuid(messageId))throw new ModelConnectionError("Missing reservation",503);
    const requested=classifyMessage(message);
    const receipt=await recordRequest(site.id,convId,visitor_id,messageId,contact,requested);

    // 4. Fetch conversation history (last 20 messages)
    const history = moderate && messageId ? await moderatedHistory(convId, messageId) : await sql`
      SELECT role, content FROM (
        SELECT id,role,content,created_at FROM messages WHERE conversation_id = ${convId}
        ORDER BY created_at DESC,id DESC LIMIT 20
      ) recent ORDER BY created_at ASC,id ASC
    `;

    const chatMessages = history
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: maskContacts(m.content as string),
      }));

    // Adopted sites use a frozen active version; draft rows never become the runtime fallback.
    const knowledgeContext = await liveKnowledge(site.id as string, message);
    const knowledge = knowledgeContext ? [] : await sql`
      SELECT id, question, answer, category FROM knowledge_entries
      WHERE site_id = ${site.id} AND enabled = true LIMIT 20
    `;
    const kdocs = knowledgeContext ? [] : await sql`
      SELECT content, version FROM knowledge_documents WHERE site_id = ${site.id}
      ORDER BY version DESC LIMIT 1
    `;
    const knowledgeDoc = kdocs.length ? kdocs[0].content as string : undefined;
    const knowledgeDocVersion = kdocs.length ? kdocs[0].version as number : null;
    const liveConfig = knowledgeContext?.configuration;

    // 6b. Check if site owner is premium (for quality scoring)
    const isPremium = await isPremiumUser(site.owner_id as string);

    // 7. Stream AI response
    const result = await chatStream({
      provider: liveConfig?.provider || settings.ai_provider || "deepseek",
      chatStyle: (liveConfig?.style as ChatStyle) || settings.chat_style || "product",
      siteName: liveConfig?.site_name || site.name as string,
      knowledgeEntries: knowledge as unknown as KnowledgeEntry[],
      knowledgeDoc,
      retrievedKnowledge: knowledgeContext?.text,
      runtimeConfiguration: liveConfig||undefined,
      siteId:site.id as string,
      connectionId:settings.model_connection_id,
      messages: chatMessages,
      abortSignal:moderate ? AbortSignal.any([req.signal, AbortSignal.timeout(18000)]) : AbortSignal.any([req.signal, AbortSignal.timeout(25000)]),
      locale: knowledgeContext ? undefined : locale,
    });

    let rawAnswer="";
    const evidence=knowledgeContext?.text ?? JSON.stringify([knowledge,knowledgeDoc]);
    const safeResult=result.pipeThrough(new TransformStream<string,string>({
      transform(part,controller){rawAnswer+=part;controller.enqueue(part);}
    })).pipeThrough(visitorOutput(message,evidence,receiptText(contact,receipt),contact.masked));
    let stream: ReadableStream<string>;
    if (moderate && messageId) {
      const reader = safeResult.getReader();
      let answer = "";
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        answer += part.value;
      }
      const action=await scanWidgetText(messageId, "output", cleanAIResponse(answer), language, req.signal);
      if (action !== "allow") return moderationResponse(action);
      stream=new ReadableStream<string>({ start(controller) { controller.enqueue(answer); controller.close(); } });
    } else {
      stream=safeResult;
    }

    // Create a TransformStream to capture full response for classification
    let fullResponse = "";
    const encoder = new TextEncoder();
    const transformStream = new TransformStream<string, Uint8Array>({
      transform(chunk, controller) {
        fullResponse += chunk;
        // Output in AI SDK data stream format: 0:"chunk"\n
        controller.enqueue(encoder.encode(`0:${JSON.stringify(chunk)}\n`));
      },
      async flush() {
        const cleaned = cleanAIResponse(fullResponse);
        const classification = classifyMessage(message, rawAnswer);
        if(receipt.queued)classification.needs_human=true;

        // --- Knowledge hit tracking ---
        const msgWords = new Set(message.toLowerCase().split(/\s+/).filter((w: string) => w.length > 2));
        const knowledgeHitIds: string[] = knowledgeContext ? [...new Set(knowledgeContext.chunks.map(chunk => chunk.item_id))] : [];
        for (const entry of knowledge) {
          const entryWords = `${entry.question} ${entry.answer}`.toLowerCase().split(/\s+/);
          const overlap = entryWords.filter((w: string) => msgWords.has(w)).length;
          if (overlap >= 2) knowledgeHitIds.push(entry.id as string);
        }

        // --- Conversation turn & re-ask detection ---
        const userMessages = chatMessages.filter((m) => m.role === "user");
        const turnNumber = userMessages.length;
        let hadReask = false;
        if (userMessages.length >= 2) {
          const prev = new Set(userMessages[userMessages.length - 2].content.toLowerCase().split(/\s+/).filter((w) => w.length > 2));
          const curr = message.toLowerCase().split(/\s+/).filter((w: string) => w.length > 2);
          const overlapCount = curr.filter((w: string) => prev.has(w)).length;
          hadReask = curr.length > 0 && overlapCount / curr.length > 0.5;
        }

        // Save AI message
        const [savedAnswer] = await sql`
          INSERT INTO messages (conversation_id, role, content, classification)
          VALUES (${convId}, 'assistant', ${cleaned}, ${JSON.stringify(classification)})
          RETURNING id
        `;
        if (moderate && messageId) {
          await sql`UPDATE widget_ai_moderation SET answer_message_id=${savedAnswer.id}
            WHERE message_id=${messageId} AND output_action='allow'`;
        }

        // Save interaction log with extended fields
        const logRows = knowledgeContext ? [{ id: await saveVersionedInteraction({ siteId: site.id as string, conversationId: convId, message, response: cleaned, classification, needsHuman: classification.needs_human, turn: turnNumber, hadReask, context: knowledgeContext }) }] : await sql`
          INSERT INTO interaction_logs (
            site_id, conversation_id, user_message, ai_response, classification,
            was_escalated, knowledge_hit_ids, knowledge_doc_version,
            conversation_turn_number, had_reask
          )
          VALUES (
            ${site.id}, ${convId}, ${message}, ${cleaned}, ${JSON.stringify(classification)},
            ${classification.needs_human}, ${knowledgeHitIds}, ${knowledgeDocVersion},
            ${turnNumber}, ${hadReask}
          )
          RETURNING id
        `;
        const logId = logRows[0]?.id as string;

        // Update knowledge entry usage stats
        if (knowledgeHitIds.length > 0) {
          sql`
            UPDATE knowledge_entries
            SET usage_count = usage_count + 1, last_used_at = now()
            WHERE id = ANY(${knowledgeHitIds}::uuid[])
          `.catch(console.error);
        }

        // Fire-and-forget quality scoring
        (async () => {
          try {
            if(!isPremium)return;
            const scores = isPremium
              ? await scoreWithAI({
                  siteId:site.id as string,
                  userMessage: message,
                  aiResponse: cleaned,
                  chatStyle: (liveConfig?.style as ChatStyle) || settings.chat_style || "product",
                })
              : scoreWithHeuristics({
                  conversationTurns: turnNumber,
                  hadEscalation: classification.needs_human,
                  hadReask,
                  responseLength: cleaned.length,
                });

            if(!scores)return;
            await sql`
              UPDATE interaction_logs SET quality_score = ${scores.overall} WHERE id = ${logId}
            `;
            await sql`
              INSERT INTO response_quality_scores (
                interaction_log_id, site_id, overall_score, relevance_score,
                completeness_score, tone_score, knowledge_hit_ids,
                knowledge_doc_version, signals
              ) VALUES (
                ${logId}, ${site.id}, ${scores.overall}, ${scores.relevance},
                ${scores.completeness}, ${scores.tone}, ${knowledgeHitIds},
                ${knowledgeDocVersion},
                ${JSON.stringify({
                  assessment_method:"model_inference",
                  outcome_verified:false,
                  conversation_turns: turnNumber,
                  had_reask: hadReask,
                  had_escalation: classification.needs_human,
                })}
              )
            `;
          } catch (e) {
            console.error("Quality scoring failed", { name: e instanceof Error ? e.name : "unknown" });
          }
        })();

        // Trigger escalation if needed
        if (classification.needs_human && !receipt.queued && process.env.SUPPORT_OPERATIONS_READY==="true") {
          await recordRequest(site.id,convId!,visitor_id,messageId,contact,classification);
        } else if (classification.needs_human && !receipt.queued) {
          const priority = classification.reason?.includes("high") ? "high" : "normal";
          const convRows = await sql`
            UPDATE conversations
            SET needs_human = true, status = 'waiting_human',
                category = ${classification.category}, priority = ${priority}
            WHERE id = ${convId} AND site_id = ${site.id}
            RETURNING *
          `;

          const recentRows = await sql`
            SELECT * FROM messages
            WHERE conversation_id = ${convId}
            ORDER BY created_at DESC
            LIMIT 5
          `;

          if (convRows.length > 0 && !contact.masked && !contact.refused) {
            await triggerEscalation({
              conversation: {...convRows[0],visitor_email:null} as unknown as Conversation,
              recentMessages: recentRows.map(row=>({...row,content:maskContacts(row.content)})) as unknown as Message[],
              classification,
              escalationEmail: settings.escalation_email,
              siteName: site.name as string,
            });
          }
        }
      },
    });

    const pipedStream = stream.pipeThrough(transformStream);
    const reader=pipedStream.getReader();
    const monitored=new ReadableStream<Uint8Array>({
      async pull(controller){try{const part=await reader.read();if(part.done)controller.close();else controller.enqueue(part.value);}catch{if(allowFailureHandoff&&!req.signal.aborted)await recordAnswerFailure(responseConversationId);controller.error(new Error('The assistant response could not be completed.'));}},
      async cancel(reason){await reader.cancel(reason);},
    });

    return new Response(monitored, {
      headers: {
        ...publicHeaders,
        "Content-Type": "text/plain; charset=utf-8",
        "X-Conversation-Id": convId,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Expose-Headers": "X-Conversation-Id, Retry-After",
      },
    });
  } catch (error) {
    if(allowFailureHandoff&&!req.signal.aborted)await recordAnswerFailure(responseConversationId);
    if (error instanceof TenantModelError) {
      return Response.json({error:error.message, code:"model_"+error.code}, {
        status:error.status, headers:{...publicHeaders,...(responseConversationId?{'X-Conversation-Id':responseConversationId}:{})}
      });
    }
    console.error("Chat API failed", { name: error instanceof Error ? error.name : "unknown" });
    const known=error instanceof ModelConnectionError||error instanceof KnowledgeError||error instanceof HttpBodyError;
    return Response.json(
      {error:error instanceof HttpBodyError?error.message:"The assistant is temporarily unavailable. Your conversation can still receive human replies."},
      {status:known?error.status:500,headers:{...publicHeaders,...(responseConversationId?{'X-Conversation-Id':responseConversationId}:{})}}
    );
  }
}

export async function OPTIONS() {
  return new Response(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
