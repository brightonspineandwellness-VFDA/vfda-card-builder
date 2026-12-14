import "server-only";

// The completeness check that stands between a doctor and "done": quick rules
// first (no AI needed to catch "test"), then the AI check against VFDA's
// standard for each section. A result only counts for the exact card it
// checked: any edit or rebuild means checking again.

import { createHash } from "node:crypto";
import { checkCard, type PracticeContext } from "@/lib/ai";
import type { Builder, BuilderVersion, CardDraft, Interview, Quality, QualityIssue } from "@/lib/builders";

export const cardHash = (card: CardDraft) => createHash("sha256").update(JSON.stringify(card)).digest("hex").slice(0, 16);

// Passed, for this exact card.
export const qualityPassed = (i: Pick<Interview, "card" | "quality"> | null | undefined) =>
  !!i?.card && !!i.quality?.passed && i.quality.card_hash === cardHash(i.card);

const PLACEHOLDER = /\[\s*doctor to confirm/i;
const words = (s: string) => (s.match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) ?? []).length;
const JUNK = /^(test(ing)?|asdf+|idk|n\/?a|na|none|nothing|ok(ay)?|yes|no|same|skip|x+|\.+|-+|\?+|lol|hi|hello|k|fine|good)$/i;

// The doctor's own input: their real answers, plus an uploaded document.
function doctorWords(i: Interview) {
  const answers = i.messages.filter((m) => m.role === "user" && m.kind !== "upload").map((m) => m.text.trim());
  const real = answers.filter((a) => !JUNK.test(a.replace(/[!.\s]+$/g, "")));
  return { answerWords: real.reduce((n, a) => n + words(a), 0), docWords: i.sop_text ? words(i.sop_text) : 0, junk: answers.length - real.length };
}

export async function runQualityCheck(input: {
  builder: Builder;
  version: BuilderVersion;
  knowledge: { name: string; content: string }[];
  interview: Interview & { card: CardDraft };
  practice: PracticeContext;
}): Promise<Quality> {
  const { interview: i, version: v } = input;
  const at = new Date().toISOString();
  const hash = cardHash(i.card);
  const titleOf = (key: string) => v.sections.find((s) => s.key === key)?.title ?? key;

  // 1. Rules: no AI needed.
  const issues: QualityIssue[] = [];
  const open = v.sections.filter((s) => !i.sections_done.includes(s.key));
  for (const s of open) issues.push({ section: s.title, key: s.key, problem: "Not answered yet in the interview." });
  const { answerWords, docWords, junk } = doctorWords(i);
  // Confirmed info from the practice's other cards legitimately shortens later interviews.
  const needed = (input.practice.prior.some((a) => a.confirmed) ? 10 : 20) * v.sections.length;
  if (docWords < 150 && answerWords < needed)
    issues.push({
      section: "Your answers",
      problem: `Your answers are too short for your VA to train on (${answerWords} words${junk ? `, ${junk} placeholder answers like "test"` : ""}). Give real detail for each part, or upload your current SOP.`,
    });
  const placeholders = [i.card.description, ...i.card.checklists.flatMap((c) => [c.name, ...c.items])].filter((t) => PLACEHOLDER.test(t)).length;
  if (placeholders)
    issues.push({ section: "The card", problem: `${placeholders} line${placeholders === 1 ? " still says" : "s still say"} "[Doctor to confirm ...]". Fill ${placeholders === 1 ? "it" : "them"} in or delete ${placeholders === 1 ? "it" : "them"}.` });
  if (issues.length)
    return { passed: false, card_hash: hash, at, issues, invented: [], summary: "This card isn't finished yet. Fix the points below, then check again." };

  // 2. The AI check against VFDA's standard.
  const r = await checkCard({ practice: input.practice, builder: input.builder, version: v, knowledge: input.knowledge, sopName: i.sop_name, sopText: i.sop_text, messages: i.messages, card: i.card });
  const keys = new Set(v.sections.map((s) => s.key));
  const judged = r.sections.filter((s) => keys.has(s.key));
  for (const s of judged)
    if (s.verdict === "thin" || s.verdict === "missing")
      issues.push({ section: titleOf(s.key), key: s.key, problem: s.problem || (s.verdict === "missing" ? "Not answered." : "Needs more detail for your VA.") });
  // Not done by the office, or flagged for VFDA help: fine one by one, but most of a card means VFDA reviews it.
  const notDone = judged.filter((s) => s.verdict === "office_doesnt_do_this" || s.verdict === "flagged_for_vfda").length;
  const needsReview = notDone > Math.floor(v.sections.length / 3);
  const critical = r.critical_gaps.map((x) => x.trim()).filter(Boolean).slice(0, 10);
  const invented = r.invented.map((x) => x.trim()).filter(Boolean).slice(0, 10);
  if (needsReview && !issues.length && !invented.length)
    return {
      passed: false,
      needs_review: true,
      card_hash: hash,
      at,
      issues: [],
      invented: [],
      summary: `${notDone} of the ${v.sections.length} parts of this card are either not done by your office or need VFDA's help, so VFDA will go over it with you before it's finished.`,
      critical: critical.length ? critical : undefined,
    };
  return {
    needs_review: needsReview || undefined,
    critical: critical.length ? critical : undefined,
    passed: issues.length === 0 && invented.length === 0 && !needsReview,
    card_hash: hash,
    at,
    issues,
    invented,
    summary: issues.length || invented.length ? r.summary || "Almost there. Fix the points below, then check again." : r.summary || "Finished: your card is complete.",
  };
}
