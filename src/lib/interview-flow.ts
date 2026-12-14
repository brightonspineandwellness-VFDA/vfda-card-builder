// Keeps the interview on the card's rails: which section is being asked, how
// many times the doctor has answered on it, and when the interview is over.
// Pure functions (no server imports) so they can be unit tested with node --test.

import type { Message, Section } from "@/lib/builders";

// First answer plus two follow-ups. On the third answer the builder takes what
// it has and moves to the next section; gaps show on the card as
// "[Doctor to confirm]" and the completeness check asks about them once.
export const MAX_ANSWERS_PER_SECTION = 3;

export const END = "__end__";

export function currentSection(sections: Section[], done: string[]): Section | undefined {
  return sections.find((s) => !done.includes(s.key));
}

// The doctor's answers on `key` since the builder started asking about it.
// Walks back from the end while the builder's messages are about `key`.
// A message followed by a scope redirect doesn't count: it wasn't an answer.
export function answersOnSection(messages: Message[], key: string): number {
  let count = 0;
  let pending = 0; // doctor messages after the builder message we reach next, going back
  let skipNext = false; // the doctor message a scope redirect answered: not an answer
  for (let n = messages.length - 1; n >= 0; n--) {
    const m = messages[n];
    if (m.role === "user") {
      if (skipNext) skipNext = false;
      else if (m.kind !== "upload") pending++;
      continue;
    }
    if (m.section !== key) break;
    count += pending;
    pending = 0;
    skipNext = m.kind === "redirect";
  }
  return count;
}

export function closingLine(hasCard: boolean): string {
  return hasCard
    ? 'That\'s everything for this card. Click "Rebuild from my answers", then "Check & finish card".'
    : 'That\'s everything for this card. Click "Build my card" to see it.';
}
