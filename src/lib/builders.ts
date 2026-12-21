import "server-only";

// Builders (the GPTs), their live version, clinics' access and interviews.
// All reads use the service-role client after the caller has been checked
// (requireRole / authorize), so prompts never reach a doctor's browser.

import { createAdminClient } from "@/lib/supabase/server";

export type Db = ReturnType<typeof createAdminClient>;

export type Section = { key: string; title: string; question: string };

export type LabelColor = "green" | "yellow" | "orange" | "red" | "purple" | "blue" | "sky" | "lime" | "pink" | "black";
export const LABEL_COLORS: LabelColor[] = ["green", "yellow", "orange", "red", "purple", "blue", "sky", "lime", "pink", "black"];

// Trello's label colors, for the badges.
export const LABEL_HEX: Record<LabelColor, string> = {
  green: "#4BCE97",
  yellow: "#F5CD47",
  orange: "#FEA362",
  red: "#F87168",
  purple: "#9F8FEF",
  blue: "#579DFF",
  sky: "#6CC3E0",
  lime: "#94C748",
  pink: "#E774BB",
  black: "#8590A2",
};

export type Builder = {
  id: string;
  slug: string;
  name: string;
  card_title: string;
  label_color: LabelColor;
  label_name: string;
  default_list: string;
  unlock_order: number;
  active: boolean;
  current_version_id: string | null;
  // Repeatable builders (the Office-Specific SOP Architect): one interview per SOP,
  // as many as the clinic needs. Outside the unlock chain of the core cards.
  repeatable: boolean;
  // "planner": the bonus monthly planners (Flux, Kova), shown as Social Media and Marketing.
  // Always repeatable, locked until VFDA opens them for a clinic, free-flowing chat, and they
  // end in a PDF (no Trello push, no completeness check).
  // "handbook": Standing Orders, the employee handbook (one per office, open unless VFDA locks it,
  // outside the core cards' unlock chain; shown as Special equipment).
  // "extra": an optional operation (8. Ledger, billing): open any time, not part of Mission 01.
  // "safehouse": a Mission 02 debrief (slug = its step key in src/lib/steps.ts). One per office, free-flowing chat
  // like a planner, ends in a setup PDF; opens one step at a time once Mission 01 is done; the step itself is done
  // only when VFDA verifies the doctor's proof (src/lib/proofs.ts).
  kind: "card" | "planner" | "handbook" | "extra" | "safehouse";
};

export const isPlanner = (b: Pick<Builder, "kind">) => b.kind === "planner";
export const isHandbook = (b: Pick<Builder, "kind">) => b.kind === "handbook";
export const isExtra = (b: Pick<Builder, "kind">) => b.kind === "extra";
export const isSafehouse = (b: Pick<Builder, "kind">) => b.kind === "safehouse";
// Free-flowing chat that ends in a PDF (no sections, no scope check, no completeness check, no Trello push).
export const isChat = (b: Pick<Builder, "kind">) => b.kind === "planner" || b.kind === "safehouse";
// The 7 core cards (Mission 01): one interview each, in the unlock chain.
export const isCore = (b: Pick<Builder, "kind" | "repeatable">) => !b.repeatable && b.kind === "card";

export type BuilderVersion = {
  id: string;
  builder_id: string;
  version: number;
  blurb: string;
  welcome: string;
  scope: string;
  sections: Section[];
  system_prompt: string;
  note: string;
  source: string;
  created_at: string;
};

export type Message = {
  role: "assistant" | "user";
  text: string;
  at: string;
  kind?: "redirect" | "upload" | "check" | "update" | "email"; // "email": C-4's filled-in welcome email (JSON), not a chat message
  // Builder turns: what the doctor's last answer put on this card, and what was kept for other cards.
  captured?: string[];
  saved?: { fact: string; card: string }[];
};

export type CardDraft = { title: string; description: string; checklists: { name: string; items: string[] }[] };

export type Interview = {
  id: string;
  clinic_id: string;
  builder_id: string;
  seq: number; // 1 for core cards; 1, 2, 3... for each SOP of a repeatable builder
  status: "in_progress" | "pushed";
  messages: Message[];
  sections_done: string[];
  sop_name: string | null;
  sop_text: string | null;
  card: CardDraft | null;
  trello_card_id: string | null;
  trello_card_url: string | null;
  quality: Quality | null;
  pushed_at: string | null;
  updated_at: string;
};

// The last completeness check of the card. Only counts for the card it checked (card_hash).
export type QualityIssue = { section: string; problem: string; key?: string };
export type Quality = {
  passed: boolean;
  card_hash: string;
  at: string;
  issues: QualityIssue[];
  invented: string[];
  summary: string;
  overridden_by?: string;
  critical?: string[]; // critical gaps under the VFDA Mandatory Standards: VFDA is alerted, the card can still finish
  needs_review?: boolean; // the office doesn't do most of this card: VFDA reviews it with the doctor
  rules?: number; // which check rules produced this (older failed results get re-checked)
  conflicts?: string[]; // answers that don't match, for VFDA to confirm with the doctor. Doesn't block.
  notes?: string[]; // passed with gaps: what VFDA follows up on (thin parts, builder-added lines). Doesn't block.
};

export type Clinic = {
  id: string;
  name: string;
  trello_board_id: string | null;
  trello_board_url: string | null;
  trello_board_name: string | null;
  unlock_mode: "auto" | "manual";
  created_at: string;
};

const BUILDER_COLS = "id, slug, name, card_title, label_color, label_name, default_list, unlock_order, active, current_version_id, repeatable, kind";
const VERSION_COLS = "id, builder_id, version, blurb, welcome, scope, sections, system_prompt, note, source, created_at";
const INTERVIEW_COLS =
  "id, clinic_id, builder_id, seq, status, messages, sections_done, sop_name, sop_text, card, trello_card_id, trello_card_url, quality, pushed_at, updated_at";

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export async function listBuilders(db: Db, opts: { activeOnly?: boolean } = {}): Promise<Builder[]> {
  let q = db.from("builders").select(BUILDER_COLS).order("unlock_order").order("created_at");
  if (opts.activeOnly) q = q.eq("active", true);
  return must(await q) as Builder[];
}

export async function getBuilder(db: Db, by: { slug?: string; id?: string }): Promise<Builder | null> {
  const q = db.from("builders").select(BUILDER_COLS);
  const r = by.id ? await q.eq("id", by.id).maybeSingle() : await q.eq("slug", by.slug ?? "").maybeSingle();
  return must(r) as Builder | null;
}

export async function getVersion(db: Db, id: string | null): Promise<BuilderVersion | null> {
  if (!id) return null;
  return must(await db.from("builder_versions").select(VERSION_COLS).eq("id", id).maybeSingle()) as BuilderVersion | null;
}

export async function getVersions(db: Db, builderIds: string[]): Promise<Map<string, BuilderVersion>> {
  if (!builderIds.length) return new Map();
  const rows = must(await db.from("builder_versions").select(VERSION_COLS).in("builder_id", builderIds)) as BuilderVersion[];
  return new Map(rows.map((v) => [v.id, v]));
}

export async function listVersionHistory(db: Db, builderId: string) {
  return must(
    await db.from("builder_versions").select("id, version, note, source, created_at").eq("builder_id", builderId).order("version", { ascending: false }),
  ) as { id: string; version: number; note: string; source: string; created_at: string }[];
}

export async function getClinic(db: Db, id: string): Promise<Clinic | null> {
  return must(
    await db.from("clinics").select("id, name, trello_board_id, trello_board_url, trello_board_name, unlock_mode, created_at").eq("id", id).maybeSingle(),
  ) as Clinic | null;
}

export async function getInterviews(db: Db, clinicId: string): Promise<Interview[]> {
  return must(await db.from("interviews").select(INTERVIEW_COLS).eq("clinic_id", clinicId).order("seq")) as Interview[];
}

export async function getOverrides(db: Db, clinicId: string): Promise<Map<string, "locked" | "open">> {
  const rows = must(await db.from("clinic_builders").select("builder_id, override").eq("clinic_id", clinicId)) as {
    builder_id: string;
    override: "locked" | "open" | null;
  }[];
  return new Map(rows.filter((r) => r.override).map((r) => [r.builder_id, r.override!]));
}

export { INTERVIEW_COLS };

export async function getKnowledge(db: Db, builderId: string) {
  return must(
    await db.from("knowledge_files").select("id, name, content, source, created_at").eq("builder_id", builderId).order("created_at"),
  ) as { id: string; name: string; content: string; source: "upload" | "claude_project"; created_at: string }[];
}

// "Your Words for Chiropractic" -> "your-words-for-chiropractic"
export const slugify = (s: string, max = 40) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");

// Sections as admins edit them: "## Title" then the question on the lines below.
export function sectionsToText(sections: Section[]): string {
  return sections.map((s) => `## ${s.title}\n${s.question}`).join("\n\n");
}

export function textToSections(text: string): { sections: Section[]; error: string | null } {
  const sections: Section[] = [];
  let current: { title: string; lines: string[] } | null = null;
  const flush = () => {
    if (!current) return;
    const question = current.lines.join("\n").trim();
    sections.push({ key: slugify(current.title) || `section-${sections.length + 1}`, title: current.title, question });
  };
  for (const line of text.replace(/\r/g, "").split("\n")) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) {
      flush();
      current = { title: m[1], lines: [] };
    } else if (current) current.lines.push(line);
    else if (line.trim()) return { sections: [], error: 'Start each section with a line like "## Section title".' };
  }
  flush();
  if (!sections.length) return { sections, error: "Add at least one section." };
  const empty = sections.find((s) => !s.question);
  if (empty) return { sections, error: `Section "${empty.title}" needs a question under its title.` };
  const keys = new Set<string>();
  for (const s of sections) {
    if (keys.has(s.key)) return { sections, error: `Two sections are both called "${s.title}". Give each a different title.` };
    keys.add(s.key);
  }
  return { sections, error: null };
}
