import "server-only";

// The completeness check that stands between a doctor and "done": quick rules
// first (no AI needed to catch "test"), then the AI check against VFDA's
// standard for each section. A result only counts for the exact card it
// checked: any edit or rebuild means checking again.

import { createHash } from "node:crypto";
import { checkCard, type PracticeContext } from "@/lib/ai";
import type { Builder, BuilderVersion, CardDraft, Interview, Quality } from "@/lib/builders";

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

// VFDA's rule: get as much from the doctor as possible, then let them finish. The only thing that
// sends a doctor back to the interview is no real answers at all (only throwaway answers like "test").
// Uploading an SOP is optional: an upload just counts as answers when there is one.
// Gaps, answers that don't match, and safety items are listed on the PDF and sent to VFDA.
export const QUALITY_RULES = 3; // bump when the rules change: older failed checks are run again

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
  // Not findings: "invented" items the model itself says are fine or come from the office's other cards.
  // Facts borrowed from the office's other cards and VFDA's own template text aren't invented either.
  const notInvented =
    /\b(not invented|no invented|nothing invented|which is fine|is fine|consistent with|from (another|the office's other|its other) card|(confirmed|stated|given) (on|in) (another|card|the office)|came from (the|another|its|an?) [\w&' -]{0,40}card|from the [\w&' -]{1,40} card\b|vfda('s)? (template|standard|default|wording|method)|from (the )?template|template (text|wording|default))/i;
  const invented = r.invented.map((x) => x.trim()).filter((x) => x && !notInvented.test(x)).slice(0, 10);
  // The model sometimes lists a correction and then says so ("this is a correction, not a conflict"): drop those.
  // Not conflicts either: an answer the doctor later corrected, something simply not mentioned, more detail on the
  // same fact, or a question still open.
  const notConflict =
    /\bcorrection\b|not a (real |true )?conflict|no (real |actual )?conflict|isn't a conflict|consistent with|\b(are|is) consistent\b|later corrected|(doctor|they|he|she) corrected|was corrected|corrected (this|it|that)|not mentioned|never (said|mentioned|stated|says)|(doesn't|does not|didn't|did not) (say|mention|specify|state)|no [\w ]{0,30} (is |was )?mentioned|more detail|adds? detail|more specific|still open|open question|not yet (decided|answered)/i;
  const conflicts = r.conflicts.map((x) => x.trim()).filter((x) => x && !notConflict.test(x)).slice(0, 6);

  // 3. Finished. Gaps, mismatches and safety items go on the PDF and to VFDA; they never block.
  const notes = [
    ...judged
      // A verdict with no problem written is noise on a section the doctor answered: only real problems become notes.
      .filter((s) => s.verdict === "missing" || ((s.verdict === "thin" || s.verdict === "flagged_for_vfda") && s.problem?.trim()))
      .map((s) => `${titleOf(s.key)}: ${s.problem?.trim() || "VFDA will help you fill this in."}`)
      // Not findings: a "problem" that says the section is fine.
      .filter((n) => !/\b(no (gaps?|issues?|problems?)|nothing (is )?missing|is complete|fully covered)\b/i.test(n)),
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
    conflicts: conflicts.length ? conflicts : undefined,
    critical: critical.length ? critical : undefined,
    summary: notes.length || critical.length || conflicts.length ? "Finished. A few items are noted for VFDA to go over with you." : "Finished: your card is complete.",
  };
}
