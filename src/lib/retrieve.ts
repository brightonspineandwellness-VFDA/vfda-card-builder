import "server-only";

// Reference retrieval for large knowledge files (e.g. the Chiropractic VA Black Book,
// ~285k characters): instead of sending the whole file, send only the sections that
// best match the conversation. Small files (the Trello templates) are sent whole.
//
// Sections: "### Title" headings if the file has them, else ~2,000-character windows.
// Ranking: BM25 over the section text, with the title counted twice.

export const RETRIEVE_OVER_CHARS = 50_000;

type Section = { title: string; text: string; tokens: string[] };
type Index = { sections: Section[]; df: Map<string, number>; avgLen: number };

const STOP = new Set(
  "a an and are as at be been but by can do does for from has have how i if in into is it its me my no not of on or our so than that the their them then there these they this to up us was we were what when where which who why will with you your".split(" "),
);
const tokenize = (s: string) =>
  (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w));

const cache = new Map<string, Index>();

function indexOf(content: string): Index {
  const key = `${content.length}:${content.slice(0, 200)}:${content.slice(-200)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let raw: { title: string; text: string }[];
  const parts = content.split(/\n(?=### )/);
  if (parts.length >= 5) {
    raw = parts
      .filter((p) => p.startsWith("### "))
      .map((p) => {
        const nl = p.indexOf("\n");
        return { title: p.slice(4, nl < 0 ? undefined : nl).trim(), text: p.trim() };
      });
  } else {
    raw = [];
    let buf = "";
    for (const para of content.split(/\n{2,}/)) {
      if (buf && buf.length + para.length > 2000) {
        raw.push({ title: buf.split("\n")[0].slice(0, 80), text: buf });
        buf = "";
      }
      buf += (buf ? "\n\n" : "") + para;
    }
    if (buf) raw.push({ title: buf.split("\n")[0].slice(0, 80), text: buf });
  }
  const sections = raw.map((r) => ({ ...r, tokens: [...tokenize(r.title), ...tokenize(r.title), ...tokenize(r.text)] }));
  const df = new Map<string, number>();
  for (const s of sections) for (const t of new Set(s.tokens)) df.set(t, (df.get(t) ?? 0) + 1);
  const idx = { sections, df, avgLen: sections.reduce((n, s) => n + s.tokens.length, 0) / Math.max(1, sections.length) };
  if (cache.size > 20) cache.clear();
  cache.set(key, idx);
  return idx;
}

export function retrieve(content: string, query: string, k: number): { title: string; text: string }[] {
  const idx = indexOf(content);
  const q = [...new Set(tokenize(query))];
  if (!q.length) return [];
  const N = idx.sections.length;
  const scored = idx.sections.map((s) => {
    const tf = new Map<string, number>();
    for (const t of s.tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    for (const t of q) {
      const f = tf.get(t);
      if (!f) continue;
      const n = idx.df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += (idf * f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (s.tokens.length / idx.avgLen)));
    }
    return { s, score };
  });
  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ s }) => ({ title: s.title, text: s.text }));
}
