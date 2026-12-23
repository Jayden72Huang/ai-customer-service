import {TenantModelError} from "@/core/ai/tenant-model";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { eligibleTaskSites } from "./task-scope";
import { callAI, extractJSON } from "@/lib/ai-call";
import { detectGaps } from "@/lib/gap-detector";

export const maxDuration = 120;

interface DiagnosisResult {
  new_qa_suggestions: Array<{ question: string; answer: string; category: string; reason: string }>;
  rewrite_suggestions: Array<{ topic: string; improved_answer: string; reason: string }>;
  alerts: Array<{ severity: string; message: string }>;
}

export async function POST(req: NextRequest) {
  const premiumSites = await eligibleTaskSites(req);
  if (premiumSites instanceof Response) return premiumSites;
  const sql = getDb();

  if (premiumSites.length === 0) {
    return Response.json({ message: "No premium sites", processed: 0 });
  }

  const results: { site: string; gaps: number; suggestions: number; alerts: number; error?: string }[] = [];
  const deadline=Date.now()+45000;

  for (const site of premiumSites) {
    if(Date.now()>deadline)break;
    try {
      if(process.env.SUPPORT_OPERATIONS_READY==='true'){
        const {runSiteOperations}=await import('@/modules/operations/cron');
        await runSiteOperations(String(site.owner_id),String(site.id),'daily');
      }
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

      const raw = await callAI({ siteId: site.id as string, prompt: diagnosisPrompt, temperature: 0.3, maxTokens: 2000 });
      const diagnosis = raw ? extractJSON<DiagnosisResult>(raw) : null;

      // Model diagnosis is an opportunity, never a factual answer for the knowledge base.
      if(!diagnosis)throw new Error("Quality diagnosis failed; no successful analysis recorded");
      const suggestionsAdded=0;
      const opportunities=[...(diagnosis.new_qa_suggestions||[]).map(s=>({topic:s.question,reason:s.reason})),...(diagnosis.rewrite_suggestions||[]).map(s=>({topic:s.topic,reason:s.reason}))].slice(0,8);
      if(opportunities.length)await sql`INSERT INTO evolution_events(site_id,event_type,description,metadata) VALUES(${site.id},'gap_detected','Review needed: model-inferred support opportunities, not confirmed knowledge',${JSON.stringify({assessment_method:'model_inference',opportunities})}::jsonb)`;

      // Save quality snapshot
      await sql`
        INSERT INTO quality_snapshots (
          site_id, snapshot_date, avg_quality_score, total_interactions,
          escalation_count, resolution_rate, category_scores,
          top_gaps
        ) VALUES (
          ${site.id}, CURRENT_DATE, ${avgQuality},
          ${totalCount}, ${escalatedCount},
          ${null},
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

        // Daily operations include durable owner notifications; no direct untracked send.
        if(process.env.SUPPORT_OPERATIONS_READY==='true'){
          const criticals=(diagnosis.alerts||[]).filter(a=>a.severity==='critical');
          if(criticals.length){const {enqueueQualityAlert}=await import('@/modules/operations/repository');await enqueueQualityAlert(String(site.owner_id),String(site.id),criticals.map(a=>a.message));}
        }

      }

      results.push({
        site: site.name as string,
        gaps: gaps.length,
        suggestions: suggestionsAdded,
        alerts: alertCount,
      });
    } catch (error) {
      results.push({ site: site.name as string, gaps: 0, suggestions: 0, alerts: 0, error: error instanceof TenantModelError ? error.message : "Quality diagnosis failed" });
    }
  }

  return Response.json({ processed: results.length, remaining_sites:premiumSites.length-results.length, results });
}
