import "server-only";

import type { BuilderAccess } from "@/lib/access";
import type { Db, Interview } from "@/lib/builders";

const now = () => new Date().toISOString();

// Creates the interview on first open, with the first question already asked.
export async function ensureInterview(db: Db, clinicId: string, entry: BuilderAccess, userId: string): Promise<Interview> {
  if (entry.interview) return entry.interview;
  const first = entry.version?.sections[0]?.question ?? "Let's get started. Tell me how your office handles this today.";
  const opening = `First question: ${entry.version?.sections[0]?.title ?? ""}\n\n${first}`.replace("First question: \n\n", "");
  await db
    .from("interviews")
    .upsert(
      { clinic_id: clinicId, builder_id: entry.builder.id, messages: [{ role: "assistant", text: opening, at: now(), section: entry.version?.sections[0]?.key }], started_by: userId },
      { onConflict: "clinic_id,builder_id", ignoreDuplicates: true },
    );
  const { data, error } = await db
    .from("interviews")
    .select("id, clinic_id, builder_id, status, messages, sections_done, sop_name, sop_text, card, trello_card_id, trello_card_url, pushed_at, updated_at")
    .eq("clinic_id", clinicId)
    .eq("builder_id", entry.builder.id)
    .single();
  if (error) throw new Error(error.message);
  return data as Interview;
}

