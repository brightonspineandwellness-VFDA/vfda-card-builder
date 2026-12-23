import "server-only";

// Mission 02's Trello cards (8-18 on VFDA's Team Flow 2025 board). Each step ends with its card on the office's own
// board, in VFDA's layout and the office's words: the Trello board is what teaches the VA.
// The templates are VFDA's proprietary format, kept server-side in public.card_templates (key = the step key),
// never shown to or downloadable by doctors. A-3 (ScreenConnect, a live install) has no card.

import type { CardDraft, Db, LabelColor } from "@/lib/builders";

export type CardTemplate = { name: string; cover: LabelColor | null; desc: string; checklists: { name: string; items: string[] }[] };

// Debrief steps whose card is built from the office's answers (Dossier A, B and C-4).
export const BUILT_CARDS = new Set(["s2-1password", "s2-slack", "s2-scripts", "s2-texting", "s2-ehr-logins", "s2-using-slack", "s2-email", "s2-modules"]);
// Read steps whose card goes onto the board as VFDA wrote it when the doctor ticks the step (C-1 to C-3).
export const COPIED_CARDS = new Set(["s2-csw", "s2-eod", "s2-decision-wheel"]);

export async function getTemplate(db: Db, key: string): Promise<CardTemplate | null> {
  const { data, error } = await db.from("card_templates").select("card").eq("key", key).maybeSingle();
  if (error) console.error("card template:", error.message);
  return (data?.card as CardTemplate | undefined) ?? null;
}

const isReview = (name: string) => name.trim().toUpperCase() === "REVIEW AND APPROVAL";

// The template as a knowledge file: the format the office's card must match.
export function templateKnowledge(t: CardTemplate) {
  return {
    name: `VFDA Trello template for this step's card: ${t.name}.json`,
    content: `This is VFDA's own card for this step (Team Flow 2025 board). The office's card must match its title, layout, sections and checklists, rewritten in this office's words with this office's tools, names, links and rules. Where the template says "please attach" or leaves a blank, fill it from the office's answers or mark it "[VFDA Review: what's missing]". Never put passwords, PINs or codes on the card: logins live in the office's password manager. Name the one this office uses (from its answers or its other cards, e.g. Keeper); where VFDA's template says 1Password, write the office's own tool, title included. Say 1Password only if that's theirs; if it isn't known yet, say "the password manager".\n\n${JSON.stringify({ ...t, checklists: t.checklists.filter((c) => !isReview(c.name)) }, null, 2)}`,
  };
}

// The card exactly as VFDA wrote it (C-1 to C-3). The push adds VFDA's REVIEW AND APPROVAL checklist itself.
export function templateCard(t: CardTemplate): CardDraft {
  return { title: t.name, description: t.desc, checklists: t.checklists.filter((c) => !isReview(c.name)) };
}
