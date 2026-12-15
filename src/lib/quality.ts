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

// What sends a doctor back to the interview (VFDA's rule; everything else finishes, with notes for VFDA):
//   1. 60% or more of the card's parts skipped or "I don't know"
//   2. no real answers (only throwaway answers like "test"). Uploading an SOP is optional and never
//      required: an upload just counts as answers when there is one.
//   3. answers that contradict each other
// Many offices don't have a process yet: that's why they're building this. Thin parts and gaps
// become notes for VFDA (and the card's VFDA Review section), not a wall.
export const SKIPPED_SHARE = 0.6;
export const QUALITY_RULES = 2; // bump when the rules change: older failed checks are run again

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

  // 1. No real answers: no AI needed.
  const { answerWords, docWords, junk } = doctorWords(i);
  if (docWords < 150 && answerWords < 5 * v.sections.length)
    return {
      rules: QUALITY_RULES,
      passed: false,
      card_hash: hash,
      at,
      issues: [
        {
          section: "Your answers",
          problem: `There aren't real answers to build from yet (${answerWords} words${junk ? `, ${junk} placeholder answers like "test"` : ""}). Answer in your own words, even roughly. (Uploading an SOP is optional, only if you already have one.)`,
        },
      ],
      invented: [],
      summary: "This card needs your real answers before it can be finished.",
    };

  // 2. The AI check.
  const r = await checkCard({ practice: input.practice, builder: input.builder, version: v, knowledge: input.knowledge, sopName: i.sop_name, sopText: i.sop_text, messages: i.messages, card: i.card });
  const keys = new Set(v.sections.map((s) => s.key));
  const judged = r.sections.filter((s) => keys.has(s.key));
  const critical = r.critical_gaps.map((x) => x.trim()).filter(Boolean).slice(0, 10);
  const invented = r.invented.map((x) => x.trim()).filter(Boolean).slice(0, 10);
  const conflicts = r.conflicts.map((x) => x.trim()).filter(Boolean).slice(0, 6);

  // Skipped or "I don't know": not answered, bare skips, or flagged as unknown.
  const skipped = judged.filter((s) => s.verdict === "missing" || s.verdict === "flagged_for_vfda");
  const tooManySkipped = v.sections.length > 0 && skipped.length / v.sections.length >= SKIPPED_SHARE;

  if (tooManySkipped || conflicts.length) {
    const issues: QualityIssue[] = [
      ...conflicts.map((c) => ({ section: "Answers that don't match", problem: c })),
      ...(tooManySkipped
        ? skipped.map((s) => ({ section: titleOf(s.key), key: s.key, problem: s.problem || "Skipped or not known yet. Tell me roughly how your office handles it today, even if it's informal." }))
        : []),
    ];
    const summary = [
      tooManySkipped ? `${skipped.length} of the ${v.sections.length} parts were skipped or answered "I don't know".` : "",
      conflicts.length ? "Some of your answers contradict each other." : "",
      "A rough answer is fine: VFDA helps you fill in the rest.",
    ]
      .filter(Boolean)
      .join(" ");
    return { rules: QUALITY_RULES, passed: false, card_hash: hash, at, issues, invented: [], summary, critical: critical.length ? critical : undefined };
  }

  // 3. Finished. What's still thin goes to VFDA as notes.
  const notes = [
    ...judged
      .filter((s) => s.verdict === "thin" || s.verdict === "missing" || s.verdict === "flagged_for_vfda")
      .map((s) => `${titleOf(s.key)}: ${s.problem || "VFDA will help you fill this in."}`),
    ...invented.map((x) => `Added by the builder, not from your answers (check it's right for your office): ${x}`),
  ].slice(0, 12);
  const placeholders = [i.card.description, ...i.card.checklists.flatMap((c) => [c.name, ...c.items])].filter((t) => PLACEHOLDER.test(t)).length;
  if (placeholders) notes.push(`${placeholders} line${placeholders === 1 ? " says" : "s say"} "[Doctor to confirm ...]": fill in when you can, or VFDA will go over ${placeholders === 1 ? "it" : "them"} with you.`);
  return {
    rules: QUALITY_RULES,
    passed: true,
    card_hash: hash,
    at,
    issues: [],
    invented,
    notes: notes.length ? notes : undefined,
    critical: critical.length ? critical : undefined,
    summary: notes.length || critical.length ? "Finished. A few items are noted for VFDA to go over with you." : "Finished: your card is complete.",
  };
}
