import "server-only";

import type { BuilderAccess } from "@/lib/access";
import { INTERVIEW_COLS, type Db, type Interview } from "@/lib/builders";

const now = () => new Date().toISOString();

// Mission 02 openers that used to ask what Mission 01's cards already say (which EHR, texting platform, inbox, computer).
// Every office reaches Mission 02 with those cards done, so these ask the doctor to confirm instead of answering again.
// They override the first question stored in the builder (Builders admin) for these steps only.
const SAFEHOUSE_OPENERS: Record<string, string> = {
  "s2-texting":
    "First: your earlier cards should already name how your office texts patients (e.g. Weave or your EHR's texting). Confirm it, or tell me what's different, and give me the office number you text from.",
  "s2-ehr-logins":
    "First: your earlier cards already name your EHR. Confirm that's the one your VA will log into, and tell me what your VA should NOT be able to do in it (for example billing, deleting patients or changing fees).",
  "s2-email":
    "First: which inbox will your VA manage? If your earlier cards already name the front desk address, just confirm it, and say whether your own inbox is off-limits.",
  "s2-connectwise":
    "First: which computer will your VA connect to, and where is it? If your earlier cards already say, just confirm it (and tell me if anyone else uses that computer during the day).",
  "s2-slack":
    "First: how does your team talk to each other during the day right now (texts, group chat, calls, Slack)? If your earlier cards already say, just confirm it.",
};

const openingOf = (entry: BuilderAccess, deadDropFiles = 0) => {
  // Planners just ask their first question (which month).
  if (entry.builder.kind === "planner") return entry.version?.sections[0]?.question ?? "Which month is this plan for?";
  // Drop "(I've pre-filled it from ...)" asides: the opening is written before anything is read, so it can't show a pre-fill.
  const first = (
    (entry.builder.kind === "safehouse" ? SAFEHOUSE_OPENERS[entry.builder.slug] : undefined) ??
    entry.version?.sections[0]?.question ??
    "Let's get started. Tell me how your office handles this today."
  ).replace(/\s*\(I've pre-filled[^)]*\)/gi, "");
  // Safehouse debriefs (Mission 02): free-flowing, so just their first question (it says "First: ...").
  const q = entry.builder.kind === "safehouse" ? first : `First question: ${entry.version?.sections[0]?.title ?? ""}\n\n${first}`.replace("First question: \n\n", "");
  return deadDropFiles
    ? `I've got the ${deadDropFiles} file${deadDropFiles === 1 ? "" : "s"} in your Dead Drop, so I'll skip whatever they already cover and only ask what's missing.\n\n${q}`
    : q;
};

// How many Dead Drop files the clinic has (0 before supabase/add-dead-drop.sql has run).
async function deadDropCount(db: Db, clinicId: string) {
  const { count, error } = await db.from("clinic_documents").select("id", { count: "exact", head: true }).eq("clinic_id", clinicId);
  return error ? 0 : (count ?? 0);
}

// Creates a core card's interview on first open, with the first question already asked.
export async function ensureInterview(db: Db, clinicId: string, entry: BuilderAccess, userId: string): Promise<Interview> {
  if (entry.interview) return entry.interview;
  await db
    .from("interviews")
    .upsert(
      { clinic_id: clinicId, builder_id: entry.builder.id, seq: 1, messages: [{ role: "assistant", text: openingOf(entry, await deadDropCount(db, clinicId)), at: now() }], started_by: userId },
      { onConflict: "clinic_id,builder_id,seq", ignoreDuplicates: true },
    );
  const { data, error } = await db
    .from("interviews")
    .select(INTERVIEW_COLS)
    .eq("clinic_id", clinicId)
    .eq("builder_id", entry.builder.id)
    .eq("seq", 1)
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as Interview;
}

// A new SOP for a repeatable builder: the next number for this clinic. Retries if two start at once.
export async function createSop(db: Db, clinicId: string, entry: BuilderAccess, userId: string): Promise<number> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: last } = await db
      .from("interviews")
      .select("seq")
      .eq("clinic_id", clinicId)
      .eq("builder_id", entry.builder.id)
      .order("seq", { ascending: false })
      .limit(1)
      .maybeSingle();
    const seq = (last?.seq ?? 0) + 1;
    const { error } = await db
      .from("interviews")
      .insert({ clinic_id: clinicId, builder_id: entry.builder.id, seq, messages: [{ role: "assistant", text: openingOf(entry, entry.builder.kind === "planner" ? 0 : await deadDropCount(db, clinicId)), at: now() }], started_by: userId });
    if (!error) return seq;
    if (!/duplicate|unique/i.test(error.message)) throw new Error(error.message);
  }
  throw new Error("Couldn't start a new SOP. Try again.");
}
