import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { callAI, extractJSON } from "@/lib/ai-call";
import { detectGaps } from "@/lib/gap-detector";

export const maxDuration = 120;

interface DiagnosisResult {
  new_qa_suggestions: Array<{ question: string; answer: string; category: string; reason: string }>;
  rewrite_suggestions: Array<{ topic: string; improved_answer: string; reason: string }>;
  alerts: Array<{ severity: string; message: string }>;
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    const { auth } = await import("@/lib/auth");
    const session = await auth();
    if (!session?.user?.id) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const sql = getDb();

  const premiumSites = await sql`
    SELECT s.id, s.name, s.settings
    FROM sites s
    JOIN users u ON u.id = s.owner_id
    WHERE u.membership = 'premium'
  `;

  if (premiumSites.length === 0) {
    return Response.json({ message: "No premium sites", processed: 0 });
  }

  const results: { site: string; gaps: number; suggestions: number; alerts: number; error?: string }[] = [];

  for (const site of premiumSites) {
    try {
      // Fetch last 24h interactions with quality data
      const logs = await sql`
        SELECT user_message, ai_response, quality_score, classification,
               knowledge_hit_ids, was_escalated
        FROM interaction_logs
        WHERE site_id = ${site.id}
          AND created_at > now() - interval '24 hours'
        ORDER BY created_at DESC
        LIMIT 200
      `;

      if (logs.length < 3) {
        results.push({ site: site.name as string, gaps: 0, suggestions: 0, alerts: 0, error: "Too few interactions" });
        continue;
      }

      // Detect gaps
      const { gaps, decliningCategories } = await detectGaps(
        site.id as string,
        logs as Array<{
          user_message: string;
          ai_response: string;
          quality_score: number | null;
          classification: { category?: string } | null;
          knowledge_hit_ids: string[] | null;
          was_escalated: boolean;
        }>
      );

      // Get worst interactions for diagnosis
      const worstLogs = [...logs]
        .filter((l) => l.quality_score !== null)
        .sort((a, b) => (a.quality_score as number) - (b.quality_score as number))
        .slice(0, 10);

      const worstSummary = worstLogs
        .map((l) => `[Score: ${(l.quality_score as number).toFixed(2)}] User: ${(l.user_message as string).slice(0, 200)} | AI: ${(l.ai_response as string).slice(0, 200)}`)
        .join("\n");

      const gapSummary = gaps
        .map((g) => `Topic: ${g.topic} (${g.frequency}x, avg quality: ${g.avgQuality})`)
        .join("\n");

      const declineSummary = decliningCategories
        .map((d) => `${d.category}: ${d.previousScore} → ${d.currentScore}`)
        .join("\n");

      // Compute daily stats
      const totalCount = logs.length;
      const escalatedCount = logs.filter((l) => l.was_escalated).length;
      const scoredLogs = logs.filter((l) => l.quality_score !== null);
      const avgQuality = scoredLogs.length > 0
        ? scoredLogs.reduce((sum, l) => sum + (l.quality_score as number), 0) / scoredLogs.length
        : null;

      // Category-level quality
      const catScores: Record<string, { sum: number; count: number }> = {};
      for (const log of scoredLogs) {
        const cat = (log.classification as { category?: string })?.category || "unknown";
        if (!catScores[cat]) catScores[cat] = { sum: 0, count: 0 };
        catScores[cat].sum += log.quality_score as number;
        catScores[cat].count++;
      }
      const categoryScores: Record<string, number> = {};
      for (const [cat, { sum, count }] of Object.entries(catScores)) {
        categoryScores[cat] = Number((sum / count).toFixed(3));
      }

      // AI diagnosis
      const diagnosisPrompt = `You are an AI customer service quality monitor. Analyze these issues and suggest fixes.

## Daily Stats:
- Interactions: ${totalCount}, Escalated: ${escalatedCount}, Avg Quality: ${avgQuality?.toFixed(2) || "N/A"}
- Category Scores: ${JSON.stringify(categoryScores)}

## Worst Interactions (lowest quality scores):
${worstSummary || "None with scores"}

## Knowledge Gaps Detected:
${gapSummary || "None"}

## Declining Categories:
${declineSummary || "None"}

## Generate a JSON diagnosis:
{
  "new_qa_suggestions": [{"question": "...", "answer": "...", "category": "...", "reason": "..."}],
  "rewrite_suggestions": [{"topic": "...", "improved_answer": "...", "reason": "..."}],
  "alerts": [{"severity": "critical/warning/info", "message": "..."}]
}

Rules:
- new_qa_suggestions: 0-5 new Q&A entries for uncovered topics
- rewrite_suggestions: 0-3 topics where existing answers should improve
- alerts: flag critical quality drops (>15% decline) or recurring escalation patterns
- Be specific, not generic. Base suggestions on the actual data above.
- If everything looks healthy, return empty arrays.

Output ONLY valid JSON, no markdown fences.`;

      const raw = await callAI({ prompt: diagnosisPrompt, temperature: 0.3, maxTokens: 2000 });
      const diagnosis = raw ? extractJSON<DiagnosisResult>(raw) : null;

      // Insert suggestions
      let suggestionsAdded = 0;

      if (diagnosis?.new_qa_suggestions) {
        for (const s of diagnosis.new_qa_suggestions) {
          if (s.question && s.answer) {
            await sql`
              INSERT INTO learning_suggestions (
                site_id, suggested_question, suggested_answer, frequency,
                status, suggestion_type, priority, context
              ) VALUES (
                ${site.id}, ${s.question}, ${s.answer}, 1,
                'pending', 'new_qa', 'medium',
                ${JSON.stringify({ reason: s.reason, source: "quality_monitor" })}
              )
            `;
            suggestionsAdded++;
          }
        }
      }

      if (diagnosis?.rewrite_suggestions) {
        for (const s of diagnosis.rewrite_suggestions) {
          if (s.topic && s.improved_answer) {
            await sql`
              INSERT INTO learning_suggestions (
                site_id, suggested_question, suggested_answer, frequency,
                status, suggestion_type, priority, context
              ) VALUES (
                ${site.id}, ${s.topic}, ${s.improved_answer}, 1,
                'pending', 'rewrite_qa', 'high',
                ${JSON.stringify({ reason: s.reason, source: "quality_monitor" })}
              )
            `;
            suggestionsAdded++;
          }
        }
      }

      // Save quality snapshot
      await sql`
        INSERT INTO quality_snapshots (
          site_id, snapshot_date, avg_quality_score, total_interactions,
          escalation_count, resolution_rate, category_scores,
          top_gaps
        ) VALUES (
          ${site.id}, CURRENT_DATE, ${avgQuality},
          ${totalCount}, ${escalatedCount},
          ${totalCount > 0 ? Number(((totalCount - escalatedCount) / totalCount).toFixed(3)) : null},
          ${JSON.stringify(categoryScores)},
          ${JSON.stringify(gaps.slice(0, 5))}
        )
        ON CONFLICT (site_id, snapshot_date) DO UPDATE SET
          avg_quality_score = EXCLUDED.avg_quality_score,
          total_interactions = EXCLUDED.total_interactions,
          escalation_count = EXCLUDED.escalation_count,
          resolution_rate = EXCLUDED.resolution_rate,
          category_scores = EXCLUDED.category_scores,
          top_gaps = EXCLUDED.top_gaps
      `;

      // Record evolution events
      let alertCount = 0;
      if (gaps.length > 0) {
        await sql`
          INSERT INTO evolution_events (site_id, event_type, description, metadata)
          VALUES (
            ${site.id}, 'gap_detected',
            ${'Detected ' + gaps.length + ' knowledge gaps'},
            ${JSON.stringify({ gaps: gaps.slice(0, 5), declining: decliningCategories })}
          )
        `;
      }

      if (diagnosis?.alerts) {
        for (const alert of diagnosis.alerts) {
          if (alert.severity === "critical" || alert.severity === "warning") {
            await sql`
              INSERT INTO evolution_events (site_id, event_type, description, metadata)
              VALUES (
                ${site.id}, 'quality_alert',
                ${alert.message.slice(0, 200)},
                ${JSON.stringify({ severity: alert.severity, avg_quality: avgQuality })}
              )
            `;
            alertCount++;
          }
        }

        // Critical alert → email notification
        const criticals = diagnosis.alerts.filter((a) => a.severity === "critical");
        if (criticals.length > 0) {
          const settings = site.settings as { escalation_email?: string };
          if (settings.escalation_email) {
            try {
              const { Resend } = await import("resend");
              const resend = new Resend(process.env.RESEND_API_KEY || "");
              await resend.emails.send({
                from: `${site.name} AI Monitor <notifications@${process.env.RESEND_DOMAIN || "resend.dev"}>`,
                to: settings.escalation_email,
                subject: `⚠️ [${site.name}] AI Quality Alert`,
                text: `Quality monitoring detected critical issues:\n\n${criticals.map((a) => `• ${a.message}`).join("\n")}\n\nAvg quality score: ${avgQuality?.toFixed(2) || "N/A"}\nEscalation rate: ${totalCount > 0 ? ((escalatedCount / totalCount) * 100).toFixed(1) : 0}%\n\nReview in your dashboard.`,
              });
            } catch (e) {
              console.error("Alert email error:", e);
            }
          }
        }
      }

      results.push({
        site: site.name as string,
        gaps: gaps.length,
        suggestions: suggestionsAdded,
        alerts: alertCount,
      });
    } catch (error) {
      results.push({ site: site.name as string, gaps: 0, suggestions: 0, alerts: 0, error: String(error) });
    }
  }

  return Response.json({ processed: results.length, results });
}
