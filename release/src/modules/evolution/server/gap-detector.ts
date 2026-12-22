import { getDb } from "@/core/database";

interface LogRow {
  user_message: string;
  ai_response: string;
  quality_score: number | null;
  classification: { category?: string } | null;
  knowledge_hit_ids: string[] | null;
  was_escalated: boolean;
}

export interface GapResult {
  gaps: Array<{
    topic: string;
    sampleMessages: string[];
    frequency: number;
    avgQuality: number;
  }>;
  decliningCategories: Array<{
    category: string;
    currentScore: number;
    previousScore: number;
  }>;
}

export async function detectGaps(siteId: string, logs: LogRow[]): Promise<GapResult> {
  // 1. Find uncovered + low quality interactions
  const uncovered = logs.filter(
    (l) =>
      (!l.knowledge_hit_ids || l.knowledge_hit_ids.length === 0) &&
      (l.quality_score === null || l.quality_score < 0.5)
  );

  // 2. Group by category and extract topics via keyword frequency
  const categoryGroups: Record<string, { messages: string[]; scores: number[] }> = {};
  for (const log of uncovered) {
    const cat = log.classification?.category || "unknown";
    if (!categoryGroups[cat]) categoryGroups[cat] = { messages: [], scores: [] };
    categoryGroups[cat].messages.push(log.user_message);
    if (log.quality_score !== null) categoryGroups[cat].scores.push(log.quality_score);
  }

  // 3. Extract top keywords per category as topic labels
  const gaps = Object.entries(categoryGroups)
    .filter(([, v]) => v.messages.length >= 2)
    .map(([category, { messages, scores }]) => {
      const wordFreq: Record<string, number> = {};
      for (const msg of messages) {
        const words = msg.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
        const seen = new Set<string>();
        for (const w of words) {
          if (!seen.has(w)) {
            wordFreq[w] = (wordFreq[w] || 0) + 1;
            seen.add(w);
          }
        }
      }
      const topWords = Object.entries(wordFreq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([w]) => w);
      const topic = topWords.length > 0 ? `${category}: ${topWords.join(", ")}` : category;
      const avgQ = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;

      return {
        topic,
        sampleMessages: messages.slice(0, 3),
        frequency: messages.length,
        avgQuality: Number(avgQ.toFixed(2)),
      };
    })
    .sort((a, b) => b.frequency - a.frequency);

  // 4. Detect declining categories by comparing quality snapshots
  const sql = getDb();
  const snapshots = await sql`
    SELECT snapshot_date, category_scores
    FROM quality_snapshots
    WHERE site_id = ${siteId}
    ORDER BY snapshot_date DESC
    LIMIT 14
  `;

  const decliningCategories: GapResult["decliningCategories"] = [];

  if (snapshots.length >= 2) {
    const recent = snapshots.slice(0, 7);
    const older = snapshots.slice(7, 14);

    const avgScores = (rows: typeof snapshots) => {
      const agg: Record<string, { sum: number; count: number }> = {};
      for (const row of rows) {
        const cats = (row.category_scores as Record<string, number>) || {};
        for (const [cat, score] of Object.entries(cats)) {
          if (!agg[cat]) agg[cat] = { sum: 0, count: 0 };
          agg[cat].sum += score;
          agg[cat].count++;
        }
      }
      const result: Record<string, number> = {};
      for (const [cat, { sum, count }] of Object.entries(agg)) {
        result[cat] = sum / count;
      }
      return result;
    };

    const recentAvg = avgScores(recent);
    const olderAvg = avgScores(older);

    for (const [cat, currentScore] of Object.entries(recentAvg)) {
      const previousScore = olderAvg[cat];
      if (previousScore !== undefined && currentScore < previousScore - 0.05) {
        decliningCategories.push({
          category: cat,
          currentScore: Number(currentScore.toFixed(2)),
          previousScore: Number(previousScore.toFixed(2)),
        });
      }
    }
  }

  return { gaps, decliningCategories };
}
