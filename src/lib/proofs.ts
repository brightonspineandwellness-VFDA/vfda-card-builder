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
  how: string[]; // numbered steps: exactly how to get the proof
  shots: { min: number; max: number; help: string };
  fields: ProofField[];
  criteria: string; // for the AI first pass and for VFDA
  vfdaChecks?: string; // what VFDA checks itself (e.g. shared Slack channels), shown on the clinic page
};

export const PROOF: Record<string, ProofSpec> = {
  "s2-1password": {
    how: [
      "Open your password manager on your computer (1Password, or the business password manager you already use).",
      "Open the shared vault (or folder / collection) for your VA. In 1Password it's called Front Desk – VA.",
      "Take a screenshot of the list of logins in it. The names only: passwords stay hidden unless you click them, so don't.",
      "Below, say which password manager and plan you use, add the screenshot, and click Submit proof.",
    ],
    intro: "A screenshot of the shared vault your VA will use in your password manager, showing the list of logins (names only).",
    shots: { min: 1, max: 2, help: "The list of logins in your VA's vault, folder or collection. No password showing." },
    fields: [
      {
        key: "plan",
        label: "Which password manager and plan do you use?",
        help: "For example: 1Password Teams Starter Pack, 1Password Business, Bitwarden Teams, Keeper Business. Using something else? Name it here.",
      },
    ],
    criteria:
      "A business password manager's shared vault, folder or collection for the front desk / VA (1Password Teams Starter Pack or Business, or another business/team plan such as Bitwarden Teams, LastPass Business or Keeper Business), whose item list includes at least: the EHR, scheduling or online booking, the patient texting platform, the phone system, and office email. Reject personal or family plans (e.g. 1Password Families) and anything that isn't a password manager (a spreadsheet, a notes app, a document).",
  },
  "s2-slack": {
    how: [
      "Open Slack on your computer and make sure every channel shows in the left sidebar.",
      "Take a screenshot of the sidebar.",
      "Open (office name)-announcements and take a screenshot of the pinned communication rules.",
      "Below, enter your office short name, add both screenshots, and click Submit proof.",
    ],
    intro: "A screenshot of your Slack sidebar showing your channels, plus the pinned communication rules. VFDA also checks the shared channels on its side.",
    shots: { min: 1, max: 3, help: "Screenshot your Slack sidebar (all channels visible) and the pinned rules in (office)-announcements." },
    fields: [{ key: "short", label: "Your office short name used in channel names", help: "e.g. brightonspine" }],
    criteria:
      "Slack sidebar showing channels named (office short name)-front-desk, -urgent, -schedule-changes, -announcements, -eod-report and -va-questions, and VFDA's shared channels (-vfda-training, -vfda-support, -vfda-shadow, -vfda-ops). A pinned message with the office's communication rules. Channel names use the office short name given.",
    vfdaChecks: "In VFDA's Slack: all 6 shared channels connected (the doctor's 2 accepted, VFDA's 4 accepted), names follow (office name)-channel.",
  },
  "s2-scripts": {
    how: [
      "Open your Trello board and find the Phone & Text Scripts card.",
      "Open the card and copy its link from your browser's address bar (it starts with trello.com/c/).",
      "Paste the link below. A screenshot of the card is optional. Click Submit proof.",
    ],
    intro: "Your Phone & Text Scripts card on your Trello board. Paste its link; VFDA checks it's there and filled in.",
    shots: { min: 0, max: 2, help: "Optional: a screenshot of the card on your board." },
    fields: [{ key: "card", label: "Link to the Phone & Text Scripts card on your Trello board" }],
    criteria: "A Trello card link (trello.com/c/...) for the office's Phone & Text Scripts card. If a screenshot is attached, it shows a yellow-labelled scripts card with filled-in scripts, not blanks or placeholders.",
    vfdaChecks: "On the office's Trello board: the Phone & Text Scripts card is in the Stage 2 yellow cards, yellow (not white), and every script and office fact is filled in.",
  },
  "s2-texting": {
    how: [
      "From your office texting platform (not anyone's personal phone), text \"(your office short name) test\" to VFDA's verification number from your setup PDF.",
      "Open your texting platform's settings and take a screenshot showing appointment reminders and missed-call text-back turned on.",
      "Below, fill in the four answers, add the screenshot, and click Submit proof.",
    ],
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
    how: [
      "In your EHR, open the users (staff) screen and take a screenshot showing your VA's user and its role. Crop out everything else.",
      "Search your patients for \"TEST\" and take a screenshot of the results (only TEST practice patients may show).",
      "If the EHR company is still creating the VA's user, skip the first screenshot and enter the date you asked them.",
      "Below, fill in the answers, add the screenshots, and click Submit proof.",
    ],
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
    how: [
      "Run the 5 drills on your drill sheet with at least one team member.",
      "VFDA sees drills 1 and 4 in your shared channels, so there's nothing to screenshot for those.",
      "Below, name who ran the drills and confirm drills 2, 3 and 5. Click Submit proof.",
    ],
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
    how: [
      "Make sure your inbox rulebook (the setup PDF) is final.",
      "Set up your VA's access to the inbox and save the login in your password manager.",
      "Below, answer the three questions and click Submit proof. A screenshot of your labels is optional.",
    ],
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
    how: [
      "Watch every hiring video in Section 4 of your Leads4Life training.",
      "Review your welcome email draft (your setup PDF) and check the hours and breaks.",
      "Below, confirm the videos and enter your VA's schedule. A screenshot of your Section 4 progress is optional. Click Submit proof.",
    ],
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
