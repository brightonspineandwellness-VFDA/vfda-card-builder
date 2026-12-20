import "server-only";

// Mission 02 proof: what the doctor submits for each safehouse step, and its record in public.step_proofs.
// Flow: the doctor finishes the step's debrief (setup PDF), does the work, then submits proof here.
//   AI first pass (src/lib/ai.ts checkProof): "reject" goes straight back to the doctor with the reasons;
//   otherwise it waits as "submitted" until VFDA verifies or rejects it on the clinic page.
//   Verified = the step's row in public.clinic_steps (what every gate reads), so the next step opens.
// "coach" steps (A-3, the live ScreenConnect install) have no doctor proof: VFDA verifies after the live session.
// "read" steps (C-1 to C-3) are ticked on the dashboard, no proof.

import type { Db } from "@/lib/builders";

export type ProofField = { key: string; label: string; help?: string; long?: boolean };
export type ProofSpec = {
  intro: string; // what to submit, shown to the doctor
  shots: { min: number; max: number; help: string };
  fields: ProofField[];
  criteria: string; // for the AI first pass and for VFDA
  vfdaChecks?: string; // what VFDA checks itself (e.g. shared Slack channels), shown on the clinic page
};

export const PROOF: Record<string, ProofSpec> = {
  "s2-1password": {
    intro: "A screenshot of your Front Desk – VA vault in 1Password, showing the list of logins (names only; passwords stay hidden).",
    shots: { min: 1, max: 2, help: "Open the Front Desk – VA vault and screenshot the item list. Make sure no password is shown." },
    fields: [{ key: "plan", label: "Which 1Password plan are you on?", help: "Teams Starter Pack or Business" }],
    criteria:
      "A 1Password vault (not a personal or Families vault) named for the front desk / VA, whose item list includes at least: the EHR, scheduling or online booking, the patient texting platform, the phone system, and office email. The plan answer should be Teams Starter Pack or Business, not Families.",
  },
  "s2-slack": {
    intro: "A screenshot of your Slack sidebar showing your channels, plus the pinned communication rules. VFDA also checks the shared channels on its side.",
    shots: { min: 1, max: 3, help: "Screenshot your Slack sidebar (all channels visible) and the pinned rules in (office)-announcements." },
    fields: [{ key: "short", label: "Your office short name used in channel names", help: "e.g. brightonspine" }],
    criteria:
      "Slack sidebar showing channels named (office short name)-front-desk, -urgent, -schedule-changes, -announcements, -eod-report and -va-questions, and VFDA's shared channels (-vfda-training, -vfda-support, -vfda-shadow, -vfda-ops). A pinned message with the office's communication rules. Channel names use the office short name given.",
    vfdaChecks: "In VFDA's Slack: all 6 shared channels connected (the doctor's 2 accepted, VFDA's 4 accepted), names follow (office name)-channel.",
  },
  "s2-scripts": {
    intro: "Your Phone & Text Scripts card on your Trello board. Paste its link; VFDA checks it's there and filled in.",
    shots: { min: 0, max: 2, help: "Optional: a screenshot of the card on your board." },
    fields: [{ key: "card", label: "Link to the Phone & Text Scripts card on your Trello board" }],
    criteria: "A Trello card link (trello.com/c/...) for the office's Phone & Text Scripts card. If a screenshot is attached, it shows a yellow-labelled scripts card with filled-in scripts, not blanks or placeholders.",
    vfdaChecks: "On the office's Trello board: the Phone & Text Scripts card is in the Stage 2 yellow cards, yellow (not white), and every script and office fact is filled in.",
  },
  "s2-texting": {
    intro: "Text \"(your office short name) test\" from your office texting platform to VFDA's verification number, then submit a screenshot of your automation settings.",
    shots: { min: 1, max: 3, help: "Screenshot your texting platform's settings showing appointment reminders and missed-call text-back turned on." },
    fields: [
      { key: "platform", label: "Texting platform", help: "EHR built-in, Aloha, Sked, or other" },
      { key: "sent", label: "When did you send the test text, and from which office number?" },
      { key: "baa", label: "Date the BAA was signed" },
      { key: "registration", label: "Business texting registration", help: "Registered, or started on (date)" },
    ],
    criteria:
      "Screenshots of a patient texting platform's settings showing appointment reminders and missed-call text-back turned ON. Answers give the platform, an office number (not a personal cell) and time for the test text, a BAA date, and a registration status (registered or started with a date).",
    vfdaChecks: "VFDA's verification number received the test text from the office number, and the reply reached the office's shared inbox.",
  },
  "s2-ehr-logins": {
    intro: "Two screenshots from your EHR: the user screen showing your VA's user and role, and a patient search filtered to \"TEST\" showing the practice patients. Crop out everything else.",
    shots: { min: 1, max: 3, help: "Only TEST patients may be visible. If the EHR company is still creating the user, submit the TEST patients and the request date." },
    fields: [
      { key: "ehr", label: "Your EHR" },
      { key: "pending", label: "If the EHR company is still creating the VA's user: the date you requested it", help: "Leave blank if the user exists" },
    ],
    criteria:
      "An EHR user-management screen showing a user for the VA with a front desk (or similar non-admin, non-provider) role; and a patient list or search showing only practice patients clearly marked TEST (e.g. TEST, Training01). If the VA user is still being created, a request date is given instead. No real patient names visible.",
  },
  "s2-using-slack": {
    intro: "Run the 5 drills from your drill sheet with at least one team member. VFDA sees drills 1 and 4 in the shared channels; confirm the rest here.",
    shots: { min: 0, max: 2, help: "Optional: screenshot of drill 2 (the urgent notification) on a phone." },
    fields: [
      { key: "people", label: "Who ran the drills? (two names and roles)" },
      { key: "done", label: "Drills 2, 3 and 5 done? Anything that didn't work?", long: true },
    ],
    criteria: "Two different people named with roles. Drills 2, 3 and 5 confirmed done in the doctor's words (not just 'yes').",
    vfdaChecks: "In the shared channels: drill 1 (threaded answer in -va-questions) and drill 4 (practice EOD with a threaded reply in -eod-report), posted by two different people.",
  },
  "s2-email": {
    intro: "Confirm your inbox rulebook is final and your VA's inbox access is set up.",
    shots: { min: 0, max: 1, help: "Optional: a screenshot of the labels/folders set up in the inbox." },
    fields: [
      { key: "inbox", label: "Which inbox will your VA run?" },
      { key: "access", label: "How will your VA get into it? (own login or delegated access, saved in 1Password)" },
      { key: "escalate", label: "Who do escalations go to?" },
    ],
    criteria: "A specific inbox named (not the doctor's personal email unless stated as intended), an access method (own login or delegated) noted as saved in 1Password, and a named escalation contact.",
  },
  "s2-modules": {
    intro: "Confirm you watched every hiring video in Section 4 of Leads4Life, and that your welcome email draft is reviewed.",
    shots: { min: 0, max: 1, help: "Optional: a screenshot of your Section 4 progress in Leads4Life." },
    fields: [
      { key: "videos", label: "Watched every Section 4 hiring video?", help: "Say which ones, or 'all 5'" },
      { key: "hours", label: "Your VA's days, hours and breaks (as in the welcome email)", long: true },
    ],
    criteria: "The doctor confirms the Section 4 videos in their own words, and gives the VA's days, hours and breaks (lunch and short breaks). If a screenshot is attached, it shows Section 4 lessons completed.",
  },
};

export type ProofStatus = "submitted" | "rejected" | "verified";
export type ProofFile = { path: string; name: string; type: string };
export type StepProof = {
  id: string;
  clinic_id: string;
  step_key: string;
  status: ProofStatus;
  fields: Record<string, string>;
  files: ProofFile[];
  ai: { verdict: "pass" | "reject" | "unsure"; reasons: string[]; summary: string; phi_or_secret: boolean } | null;
  review_note: string | null;
  submitted_at: string;
  reviewed_at: string | null;
};

export const PROOF_BUCKET = "safehouse-proofs";
export const PROOF_MAX_BYTES = 3_500_000;
export const PROOF_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

const COLS = "id, clinic_id, step_key, status, fields, files, ai, review_note, submitted_at, reviewed_at";

// The latest proof per step for a clinic. Before supabase/add-safehouse.sql has run: none.
export async function latestProofs(db: Db, clinicId: string): Promise<Map<string, StepProof>> {
  const { data, error } = await db.from("step_proofs").select(COLS).eq("clinic_id", clinicId).order("submitted_at", { ascending: false });
  if (error) {
    console.error("step_proofs:", error.message);
    return new Map();
  }
  const out = new Map<string, StepProof>();
  for (const p of (data ?? []) as StepProof[]) if (!out.has(p.step_key)) out.set(p.step_key, p);
  return out;
}

export async function getProof(db: Db, id: string): Promise<StepProof | null> {
  const { data } = await db.from("step_proofs").select(COLS).eq("id", id).maybeSingle();
  return (data as StepProof | null) ?? null;
}

// Short-lived links for VFDA to look at the screenshots.
export async function signedProofUrls(db: Db, files: ProofFile[]): Promise<string[]> {
  if (!files.length) return [];
  const { data } = await db.storage.from(PROOF_BUCKET).createSignedUrls(
    files.map((f) => f.path),
    60 * 30,
  );
  return (data ?? []).map((d) => d.signedUrl ?? "");
}
