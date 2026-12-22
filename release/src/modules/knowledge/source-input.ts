export class KnowledgeSourceError extends Error {
  constructor(message: string, readonly status = 400) { super(message); this.name = 'KnowledgeSourceError'; }
}
/** Documents remain source text. No scripts, model extraction or live knowledge writes. */
export function sourceText(value: unknown): string {
  if (typeof value !== 'string' || value.includes('\u0000')) throw new KnowledgeSourceError('Use readable UTF-8 brand text');
  const content = value.replace(/^\uFEFF/, '').trim();
  if (content.length < 20) throw new KnowledgeSourceError('The source needs at least 20 characters');
  if (content.length > 32000 || new TextEncoder().encode(content).length > 128000) throw new KnowledgeSourceError('Split the source into documents of at most 32,000 characters', 413);
  return content;
}
export function sourceFile(name: string, content: unknown): { title: string; content: string; reference: string } {
  if (!/\.(md|markdown|txt)$/i.test(name) || name.length > 200) throw new KnowledgeSourceError('Use an MD or TXT file; export other document formats to plain text first');
  return { title: name.replace(/\.(md|markdown|txt)$/i, '').slice(0, 180) || 'Brand document', content: sourceText(content), reference: `Brand file: ${name}` };
}
export function htmlSourceText(html: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const visible = html.replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/(p|div|section|article|h[1-6]|li|tr)\s*>|<br\s*\/?\s*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (whole, key: string) => {
      if (!key.startsWith('#')) return named[key.toLowerCase()] ?? whole;
      const code = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : ' ';
    }).replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n');
  return sourceText(visible);
}
