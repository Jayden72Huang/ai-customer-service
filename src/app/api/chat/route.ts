import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { chatStream } from "@/lib/ai";
import { classifyMessage, cleanAIResponse } from "@/lib/classifier";
import { triggerEscalation } from "@/lib/escalation";
import { scoreWithAI, scoreWithHeuristics } from "@/lib/quality-scorer";
import type { AIProvider, ChatStyle, KnowledgeEntry, Message, Conversation } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const { api_key, conversation_id, visitor_id, message, locale } =
      await req.json();

    if (!api_key || !message) {
      return Response.json({ error: "Missing api_key or message" }, { status: 400 });
    }

    const sql = getDb();

    // 1. Validate site by api_key
    const sites = await sql`
      SELECT * FROM sites WHERE api_key = ${api_key}
    `;

    if (sites.length === 0) {
      return Response.json({ error: "Invalid API key" }, { status: 401 });
    }

    const site = sites[0];
    const settings = site.settings as {
      ai_provider: AIProvider;
      chat_style: ChatStyle;
      escalation_email: string;
      max_messages_per_hour: number;
    };

    // 2. Get or create conversation
    let convId = conversation_id;
    if (!convId) {
      const rows = await sql`
        INSERT INTO conversations (site_id, visitor_id, status)
        VALUES (${site.id}, ${visitor_id || `anon-${Date.now()}`}, 'open')
        RETURNING id
      `;
      convId = rows[0]?.id;
    }

    if (!convId) {
      return Response.json({ error: "Failed to create conversation" }, { status: 500 });
    }

    // 3. Save user message
    await sql`
      INSERT INTO messages (conversation_id, role, content)
      VALUES (${convId}, 'user', ${message})
    `;

    // 4. Fetch conversation history (last 20 messages)
    const history = await sql`
      SELECT role, content FROM messages
      WHERE conversation_id = ${convId}
      ORDER BY created_at ASC
      LIMIT 20
    `;

    const chatMessages = history
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content as string,
      }));

    // 5. Fetch relevant knowledge entries
    const knowledge = await sql`
      SELECT id, question, answer, category FROM knowledge_entries
      WHERE site_id = ${site.id} AND enabled = true
      LIMIT 20
    `;

    // 6. Fetch latest knowledge document (evolving MD)
    const kdocs = await sql`
      SELECT content, version FROM knowledge_documents
      WHERE site_id = ${site.id}
      ORDER BY version DESC LIMIT 1
    `;
    const knowledgeDoc = kdocs.length > 0 ? (kdocs[0].content as string) : undefined;
    const knowledgeDocVersion = kdocs.length > 0 ? (kdocs[0].version as number) : null;

    // 6b. Check if site owner is premium (for quality scoring)
    const ownerRows = await sql`
      SELECT membership FROM users WHERE id = ${site.owner_id}
    `;
    const isPremium = ownerRows[0]?.membership === "premium";

    // 7. Stream AI response
    const result = await chatStream({
      provider: settings.ai_provider || "deepseek",
      chatStyle: settings.chat_style || "product",
      siteName: site.name as string,
      knowledgeEntries: knowledge as unknown as KnowledgeEntry[],
      knowledgeDoc,
      messages: chatMessages,
      locale,
    });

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
        const classification = classifyMessage(message, fullResponse);

        // --- Knowledge hit tracking ---
        const msgWords = new Set(message.toLowerCase().split(/\s+/).filter((w: string) => w.length > 2));
        const knowledgeHitIds: string[] = [];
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
        await sql`
          INSERT INTO messages (conversation_id, role, content, classification)
          VALUES (${convId}, 'assistant', ${cleaned}, ${JSON.stringify(classification)})
        `;

        // Save interaction log with extended fields
        const logRows = await sql`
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
            const scores = isPremium
              ? await scoreWithAI({
                  userMessage: message,
                  aiResponse: cleaned,
                  chatStyle: settings.chat_style || "product",
                })
              : scoreWithHeuristics({
                  conversationTurns: turnNumber,
                  hadEscalation: classification.needs_human,
                  hadReask,
                  responseLength: cleaned.length,
                });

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
                  conversation_turns: turnNumber,
                  had_reask: hadReask,
                  had_escalation: classification.needs_human,
                })}
              )
            `;
          } catch (e) {
            console.error("Quality scoring error:", e);
          }
        })();

        // Trigger escalation if needed
        if (classification.needs_human) {
          const priority = classification.reason?.includes("high") ? "high" : "normal";
          const convRows = await sql`
            UPDATE conversations
            SET needs_human = true, status = 'waiting_human',
                category = ${classification.category}, priority = ${priority}
            WHERE id = ${convId}
            RETURNING *
          `;

          const recentRows = await sql`
            SELECT * FROM messages
            WHERE conversation_id = ${convId}
            ORDER BY created_at DESC
            LIMIT 5
          `;

          if (convRows.length > 0) {
            await triggerEscalation({
              conversation: convRows[0] as unknown as Conversation,
              recentMessages: recentRows as unknown as Message[],
              classification,
              escalationEmail: settings.escalation_email,
              siteName: site.name as string,
            });
          }
        }
      },
    });

    const stream = result.textStream;
    const pipedStream = stream.pipeThrough(transformStream);

    return new Response(pipedStream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Conversation-Id": convId,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Expose-Headers": "X-Conversation-Id",
      },
    });
  } catch (error) {
    console.error("Chat API error:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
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
