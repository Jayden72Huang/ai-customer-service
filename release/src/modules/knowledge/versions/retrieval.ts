import type { KnowledgeBundle, RetrievedChunk } from "./contracts";
const stopwords = new Set("a an and are as at be by can do does for from how i in is it my of on or our please the this to what when where which who why will with you your".split(" "));
function tokens(value: string) {
  const normalized = value.normalize("NFKC").toLowerCase();
  const words = normalized.match(/[\p{L}\p{N}]+/gu) || [];
  const output = new Set<string>();
  for (const word of words) {
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word)) {
      const chars = Array.from(word); for (let i = 0; i < chars.length - 1; i++) output.add(chars[i] + chars[i + 1]);
      if (chars.length === 1) output.add(word);
    } else if (!stopwords.has(word) && word.length > 1) output.add(word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word);
  }
  return output;
}
/** Bounded lexical retrieval. Scores indicate matching evidence, never factual correctness. */
export function retrieveKnowledge(bundle: KnowledgeBundle, query: string, now = new Date()): RetrievedChunk[] {
  const terms = tokens(query); if (!terms.size) return [];
  const fragments = bundle.items.flatMap(item => {
    if (!item.enabled || (item.source.expires_at && Date.parse(item.source.expires_at) <= now.getTime())) return [];
    // Overlap preserves phrases near chunk boundaries; no document is silently used as an instruction.
    const result: { item: typeof item; excerpt: string; index: number; terms: Set<string>; title: Set<string> }[] = [];
    for (let offset = 0, index = 0; offset < item.content.length; offset += 1000, index++) result.push({ item, excerpt: item.content.slice(offset, offset + 1200), index, terms: tokens(item.content.slice(offset, offset + 1200)), title: tokens(item.title) });
    return result;
  });
  const frequencies = new Map<string, number>();
  for (const row of fragments) for (const term of terms) if (row.terms.has(term) || row.title.has(term)) frequencies.set(term, (frequencies.get(term) || 0) + 1);
  const scored = fragments.map(row => {
    let score = 0;
    for (const term of terms) { const frequency = frequencies.get(term) || 0; const weight = Math.log(1 + fragments.length / (1 + frequency)); if (row.terms.has(term)) score += weight; if (row.title.has(term)) score += 2 * weight; }
    return { ...row, score };
  }).filter(row => row.score > 0).sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id) || a.index - b.index).slice(0, 6);
  return scored.map((row, i) => ({ reference: `S${i + 1}`, chunk_id: `${row.item.id}:${row.index}`, item_id: row.item.id, title: row.item.title, excerpt: row.excerpt, score: Number(row.score.toFixed(6)), source: row.item.source }));
}
export function knowledgeEvidence(chunks: RetrievedChunk[]) {
  return chunks.length ? JSON.stringify(chunks.map(({ reference, title, excerpt, source }) => ({ reference, title, excerpt, source_status: source.confirmed ? "brand_confirmed" : "legacy_unverified" }))) : "No matching approved evidence was retrieved. Ask a clarifying question or offer human support. Do not invent a policy or promise.";
}
