// Keeps the interview on the card's rails: which section is being asked,
// whether a question belongs to the card at all, and when the interview is over.
// Pure functions (no server imports) so they can be unit tested with node --test.

import type { Section } from "@/lib/builders";

export const END = "__end__";

export function currentSection(sections: Section[], done: string[]): Section | undefined {
  return sections.find((s) => !done.includes(s.key));
}

// Every builder question must fill an open section of this card. `asksAbout`
// is the section key the model says its question is for; "none" means the
// reply asks nothing (only right once every section is done).
export function questionOnCard(sections: Section[], done: string[], asksAbout: string, allDone: boolean): boolean {
  if (allDone) return true;
  return sections.some((s) => s.key === asksAbout && !done.includes(s.key));
}

export function closingLine(hasCard: boolean): string {
  return hasCard
    ? 'That\'s everything for this card. Click "Rebuild from my answers", then "Check & finish card".'
    : 'That\'s everything for this card. Click "Build my card" to see it.';
}
