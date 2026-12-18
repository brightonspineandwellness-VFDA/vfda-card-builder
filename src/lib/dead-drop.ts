import "server-only";

// The Dead Drop: a clinic's existing SOPs, scripts, checklists and notes, uploaded once on the
// dashboard (only the extracted text is kept). Every debrief, its card build and its check read
// them alongside the card's own uploaded document, then only ask what's missing.

import type { Db } from "@/lib/builders";

export type DeadDropDoc = { id: string; name: string; text: string; created_at: string; label?: string };

export const DEAD_DROP_MAX_FILES = 25;
export const DEAD_DROP_FILE_CHARS = 60_000; // stored per file
const MERGED_CHARS = 80_000; // what a debrief reads in all

export async function loadDeadDrop(db: Db, clinicId: string): Promise<DeadDropDoc[]> {
  const { data, error } = await db.from("clinic_documents").select("id, name, text, created_at").eq("clinic_id", clinicId).order("created_at");
  // Before supabase/add-dead-drop.sql has run, everything works without it.
  if (error) {
    console.error("clinic_documents:", error.message);
    return [];
  }
  return (data ?? []) as DeadDropDoc[];
}

// The card's own uploaded document plus the office's other documents (Dead Drop files, and SOPs uploaded to the
// office's other cards), as the one document a debrief reads. The card's own document comes first.
export function withDeadDrop(own: { name: string | null; text: string | null }, docs: DeadDropDoc[]): { name: string | null; text: string | null } {
  if (!docs.length) return own;
  const parts: string[] = [];
  if (own.text) parts.push(`=== This card's own document: ${own.name ?? "upload"} ===\n${own.text}`);
  // Share the room fairly, so one long file doesn't crowd out the rest.
  const room = Math.max(4_000, Math.floor((MERGED_CHARS - (own.text?.length ?? 0)) / docs.length));
  for (const d of docs) parts.push(`=== ${d.label ?? "Dead Drop file"}: ${d.name} ===\n${d.text.length > room ? `${d.text.slice(0, room)}\n[…cut for length]` : d.text}`);
  return {
    name: own.text ? `${own.name ?? "upload"} + ${docs.length} office file${docs.length === 1 ? "" : "s"}` : `${docs.length} office file${docs.length === 1 ? "" : "s"}`,
    text: parts.join("\n\n").slice(0, MERGED_CHARS + 20_000),
  };
}
