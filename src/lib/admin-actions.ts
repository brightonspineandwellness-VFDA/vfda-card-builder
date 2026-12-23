"use server";

// VFDA admin actions: clinics, doctors, access, builders and the knowledge
// base. Every action checks the caller is a VFDA admin first.

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import {
  getBuilder,
  getVersion,
  LABEL_COLORS,
  listBuilders,
  slugify,
  textToSections,
  type Db,
  type LabelColor,
} from "@/lib/builders";
import { extractText } from "@/lib/extract";
import { inviteDoctor, loadDoctors, removeDoctor, resendLink, type InviteResult } from "@/lib/people";
import { inactivityMessage, quietSpell } from "@/lib/inactivity";
import { dmVfda } from "@/lib/notify";
import { DEMO_M1, OPEN_M2, DEMO_QUIZ_KEY, READINESS_KEY, SHADOW_KEYS, STAGE2_KEYS, STAGE3_KEYS } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";
import { boardRef, getBoard, trelloConfigured, whoAmI } from "@/lib/trello";

export type FormState = { ok: boolean; message: string; link?: string } | null;
export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string) => ({ ok: false, error }) as const;
const okd = { ok: true, data: null } as const;
const now = () => new Date().toISOString();
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function admin(): Promise<{ db: Db; userId: string } | null> {
  const user = await getCurrentUser();
  return user?.role === "vfda_admin" ? { db: createAdminClient(), userId: user.id } : null;
}

const origin = async () => (await headers()).get("origin");

// A Trello board link -> {id, name, url}, or an error message.
async function resolveBoard(link: string): Promise<{ id: string; name: string; url: string } | { error: string } | null> {
  if (!link) return null;
  const ref = boardRef(link);
  if (!ref) return { error: "That doesn't look like a Trello board link (https://trello.com/b/…)." };
  if (!trelloConfigured()) return { error: "Trello isn't connected yet (TRELLO_API_KEY and TRELLO_TOKEN). Leave the board link empty for now." };
  try {
    const b = await getBoard(ref);
    if (b.closed) return { error: "That board is closed in Trello." };
    return { id: b.id, name: b.name, url: b.url };
  } catch (e) {
    const status = (e as { status?: number }).status;
    const me = await whoAmI();
    const who = me.ok ? `@${me.username}${me.fullName ? ` (${me.fullName})` : ""}` : null;
    if (!me.ok) return { error: me.error };
    return {
      error:
        status === 404 || status === 401 || status === 400
          ? `Trello account ${who} can't open that board. In Trello, open the board → Share → invite ${who} as a board member (being in the workspace isn't always enough), then try again.`
          : `Trello: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

// ---------------------------------------------------------------------------
// Clinics
// ---------------------------------------------------------------------------

export async function createClinic(_prev: FormState, form: FormData): Promise<FormState> {
  const a = await admin();
  if (!a) return { ok: false, message: "VFDA admins only." };
  const name = str(form, "name");
  if (!name || name.length > 200) return { ok: false, message: "Enter the clinic's name." };
  const board = await resolveBoard(str(form, "board"));
  if (board && "error" in board) return { ok: false, message: board.error };

  const { data: clinic, error } = await a.db
    .from("clinics")
    .insert({ name, trello_board_id: board?.id ?? null, trello_board_name: board?.name ?? null, trello_board_url: board?.url ?? null })
    .select("id, name")
    .single();
  if (error) return { ok: false, message: `Couldn't add the clinic: ${error.message}` };

  const doctorName = str(form, "doctor");
  const email = str(form, "email");
  let invite: InviteResult | null = null;
  if (doctorName || email) invite = await inviteDoctor(a.db, { clinicId: clinic.id, clinicName: clinic.name, name: doctorName, email, origin: await origin() });
  refresh();
  if (invite && !invite.ok) return { ok: false, message: `${name} added, but the doctor wasn't: ${invite.message} Add them on the clinic's page.` };
  return { ok: true, message: invite ? `${name} added. ${invite.message}` : `${name} added. Add a doctor on its page.`, link: invite?.link };
}

export async function updateClinic(clinicId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const a = await admin();
  if (!a || !UUID.test(clinicId)) return { ok: false, message: "VFDA admins only." };
  const name = str(form, "name");
  if (!name || name.length > 200) return { ok: false, message: "Enter the clinic's name." };
  const link = str(form, "board");
  const patch: Record<string, unknown> = { name, updated_at: now() };
  if (!link) Object.assign(patch, { trello_board_id: null, trello_board_name: null, trello_board_url: null });
  else {
    const board = await resolveBoard(link);
    if (board && "error" in board) return { ok: false, message: board.error };
    if (board) Object.assign(patch, { trello_board_id: board.id, trello_board_name: board.name, trello_board_url: board.url });
  }
  const { error } = await a.db.from("clinics").update(patch).eq("id", clinicId);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: patch.trello_board_name ? `Saved. Board: ${patch.trello_board_name}.` : "Saved." };
}

// Deletes the clinic, its doctors' logins and its interviews. Cards already
// pushed stay on the clinic's Trello board.
export async function deleteClinic(clinicId: string, confirmName: string): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId)) return fail("VFDA admins only.");
  const { data: clinic } = await a.db.from("clinics").select("id, name").eq("id", clinicId).maybeSingle();
  if (!clinic) return fail("Clinic not found.");
  if (confirmName.trim().toLowerCase() !== clinic.name.trim().toLowerCase()) return fail("Type the clinic's name exactly to confirm.");
  const { data: doctors } = await a.db.from("profiles").select("id").eq("clinic_id", clinicId).eq("role", "doctor");
  for (const d of doctors ?? []) {
    const { error } = await a.db.auth.admin.deleteUser(d.id);
    if (error) return fail(`Couldn't remove a doctor's login: ${error.message}. Nothing else was deleted.`);
  }
  const { error } = await a.db.from("clinics").delete().eq("id", clinicId);
  if (error) return fail(error.message);
  redirect("/admin");
}

export async function setUnlockMode(clinicId: string, mode: "auto" | "manual"): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId) || !["auto", "manual"].includes(mode)) return fail("Not allowed.");
  const { error } = await a.db.from("clinics").update({ unlock_mode: mode, updated_at: now() }).eq("id", clinicId);
  if (error) return fail(error.message);
  refresh();
  return okd;
}

// override: "locked" | "open" | null (null = follow the clinic's unlock mode).
export async function setOverride(clinicId: string, builderId: string, override: "locked" | "open" | null): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId) || !UUID.test(builderId) || ![null, "locked", "open"].includes(override)) return fail("Not allowed.");
  const { error } = await a.db
    .from("clinic_builders")
    .upsert({ clinic_id: clinicId, builder_id: builderId, override, updated_at: now() }, { onConflict: "clinic_id,builder_id" });
  if (error) return fail(error.message);
  refresh();
  return okd;
}

export async function setAllOverrides(clinicId: string, override: "open" | "locked" | null): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId)) return fail("Not allowed.");
  const builders = await listBuilders(a.db, { activeOnly: true });
  let ids = builders.map((b) => b.id);
  if (override === "locked") {
    // "Lock all not started": leave cards the doctor already started alone.
    const { data } = await a.db.from("interviews").select("builder_id, messages, status").eq("clinic_id", clinicId);
    const started = new Set(
      (data ?? []).filter((i) => i.status === "pushed" || (i.messages as { role: string }[]).some((m) => m.role === "user")).map((i) => i.builder_id),
    );
    ids = ids.filter((id) => !started.has(id));
  }
  if (!ids.length) return okd;
  const { error } = await a.db
    .from("clinic_builders")
    .upsert(ids.map((builder_id) => ({ clinic_id: clinicId, builder_id, override, updated_at: now() })), { onConflict: "clinic_id,builder_id" });
  if (error) return fail(error.message);
  refresh();
  return okd;
}

// Clears one interview so the doctor starts that card over (seq: which SOP, for
// a repeatable builder; deleting it removes that SOP). The Trello card stays.
export async function resetInterview(clinicId: string, builderId: string, seq = 1): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId) || !UUID.test(builderId) || !Number.isInteger(seq) || seq < 1) return fail("Not allowed.");
  const { error } = await a.db.from("interviews").delete().eq("clinic_id", clinicId).eq("builder_id", builderId).eq("seq", seq);
  if (error) return fail(error.message);
  // The operation starts over: drop its sealed (PDF downloaded) and clearance-request marks too.
  const { data: b } = await a.db.from("builders").select("slug").eq("id", builderId).maybeSingle();
  if (b?.slug) await a.db.from("clinic_steps").delete().eq("clinic_id", clinicId).in("step_key", [`sealed:${b.slug}`, `clearance-req:${b.slug}`, `pdf:${b.slug}`]);
  refresh();
  return okd;
}

// ---------------------------------------------------------------------------
// Doctors
// ---------------------------------------------------------------------------

export async function addDoctor(clinicId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const a = await admin();
  if (!a || !UUID.test(clinicId)) return { ok: false, message: "VFDA admins only." };
  const { data: clinic } = await a.db.from("clinics").select("name").eq("id", clinicId).maybeSingle();
  if (!clinic) return { ok: false, message: "Clinic not found." };
  const r = await inviteDoctor(a.db, { clinicId, clinicName: clinic.name, name: str(form, "name"), email: str(form, "email"), origin: await origin() });
  if (r.ok) refresh();
  return r;
}

export async function resendDoctorLink(clinicId: string, doctorId: string): Promise<FormState> {
  const a = await admin();
  if (!a || !UUID.test(clinicId) || !UUID.test(doctorId)) return { ok: false, message: "Not allowed." };
  const { data: clinic } = await a.db.from("clinics").select("name").eq("id", clinicId).maybeSingle();
  return resendLink(a.db, clinicId, clinic?.name ?? "", doctorId, await origin());
}

export async function removeDoctorAction(clinicId: string, doctorId: string): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId) || !UUID.test(doctorId)) return fail("Not allowed.");
  const err = await removeDoctor(a.db, clinicId, doctorId);
  if (err) return fail(err);
  refresh();
  return okd;
}

// ---------------------------------------------------------------------------
// Builders and the knowledge base
// ---------------------------------------------------------------------------

const DEFAULT_SECTIONS = "## First section\nThe first question you want the doctor to answer.";

export async function createBuilder(_prev: FormState, form: FormData): Promise<FormState> {
  const a = await admin();
  if (!a) return { ok: false, message: "VFDA admins only." };
  const name = str(form, "name");
  if (!name || name.length > 200) return { ok: false, message: "Enter a name." };
  const slug = slugify(str(form, "slug") || name, 60);
  if (!slug) return { ok: false, message: "Enter a name with letters or numbers." };
  const color = (LABEL_COLORS.includes(str(form, "color") as LabelColor) ? str(form, "color") : "green") as LabelColor;
  const all = await listBuilders(a.db);
  const { data: b, error } = await a.db
    .from("builders")
    .insert({
      slug,
      name,
      card_title: str(form, "card_title") || name,
      label_color: color,
      label_name: str(form, "label_name"),
      default_list: str(form, "default_list"),
      unlock_order: (all.at(-1)?.unlock_order ?? 0) + 1,
      active: false,
    })
    .select("id")
    .single();
  if (error) return { ok: false, message: error.code === "23505" ? `A builder with the address "${slug}" already exists.` : error.message };
  const { sections } = textToSections(DEFAULT_SECTIONS);
  const { data: v, error: vErr } = await a.db
    .from("builder_versions")
    .insert({ builder_id: b.id, version: 1, sections, note: "Created", source: "edit", created_by: a.userId, welcome: `This builder creates your **${name}** card.` })
    .select("id")
    .single();
  if (vErr) return { ok: false, message: vErr.message };
  await a.db.from("builders").update({ current_version_id: v.id }).eq("id", b.id);
  redirect(`/admin/builders/${b.id}`);
}

// Saves the settings, and a new version when the prompt content changed.
export async function saveBuilder(builderId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const a = await admin();
  if (!a || !UUID.test(builderId)) return { ok: false, message: "VFDA admins only." };
  const builder = await getBuilder(a.db, { id: builderId });
  if (!builder) return { ok: false, message: "Builder not found." };
  const current = await getVersion(a.db, builder.current_version_id);

  const name = str(form, "name");
  const card_title = str(form, "card_title");
  if (!name || !card_title) return { ok: false, message: "Name and card title are needed." };
  const color = str(form, "color") as LabelColor;
  if (!LABEL_COLORS.includes(color)) return { ok: false, message: "Pick a label color." };

  const { sections, error: sectionsError } = textToSections(String(form.get("sections") ?? ""));
  if (sectionsError) return { ok: false, message: sectionsError };
  const content = {
    blurb: str(form, "blurb"),
    welcome: String(form.get("welcome") ?? "").trim(),
    scope: String(form.get("scope") ?? "").trim(),
    sections,
    system_prompt: String(form.get("system_prompt") ?? "").trim(),
  };
  if (!content.scope) return { ok: false, message: "Write the scope: it's what keeps this builder on its own topic." };

  const changed =
    !current ||
    current.blurb !== content.blurb ||
    current.welcome !== content.welcome ||
    current.scope !== content.scope ||
    current.system_prompt !== content.system_prompt ||
    JSON.stringify(current.sections) !== JSON.stringify(content.sections);

  let versionId = builder.current_version_id;
  let versionNo = current?.version ?? 0;
  if (changed) {
    const { data: last } = await a.db.from("builder_versions").select("version").eq("builder_id", builderId).order("version", { ascending: false }).limit(1).maybeSingle();
    versionNo = (last?.version ?? 0) + 1;
    const { data: v, error } = await a.db
      .from("builder_versions")
      .insert({
        builder_id: builderId,
        version: versionNo,
        ...content,
        note: str(form, "note") || "Edited",
        source: form.get("imported") === "1" ? "import" : "edit",
        created_by: a.userId,
      })
      .select("id")
      .single();
    if (error) return { ok: false, message: error.message };
    versionId = v.id;
  }
  const { error } = await a.db
    .from("builders")
    .update({
      name,
      card_title,
      label_color: color,
      label_name: str(form, "label_name"),
      default_list: str(form, "default_list"),
      active: form.get("active") === "on",
      current_version_id: versionId,
      updated_at: now(),
    })
    .eq("id", builderId);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: changed ? `Saved as version ${versionNo}. Live for every clinic now.` : "Settings saved. (Prompt unchanged, so no new version.)" };
}

export async function rollbackBuilder(builderId: string, versionId: string): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(builderId) || !UUID.test(versionId)) return fail("Not allowed.");
  const old = await getVersion(a.db, versionId);
  if (!old || old.builder_id !== builderId) return fail("Version not found.");
  const { data: last } = await a.db.from("builder_versions").select("version").eq("builder_id", builderId).order("version", { ascending: false }).limit(1).maybeSingle();
  const { data: v, error } = await a.db
    .from("builder_versions")
    .insert({
      builder_id: builderId,
      version: (last?.version ?? 0) + 1,
      blurb: old.blurb,
      welcome: old.welcome,
      scope: old.scope,
      sections: old.sections,
      system_prompt: old.system_prompt,
      note: `Rolled back to version ${old.version}`,
      source: "rollback",
      created_by: a.userId,
    })
    .select("id")
    .single();
  if (error) return fail(error.message);
  await a.db.from("builders").update({ current_version_id: v.id, updated_at: now() }).eq("id", builderId);
  refresh();
  return okd;
}

export async function moveBuilder(builderId: string, direction: "up" | "down"): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(builderId)) return fail("Not allowed.");
  const all = await listBuilders(a.db);
  const i = all.findIndex((b) => b.id === builderId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= all.length) return okd;
  [all[i], all[j]] = [all[j], all[i]];
  for (const [n, b] of all.entries()) {
    if (b.unlock_order !== n + 1) await a.db.from("builders").update({ unlock_order: n + 1 }).eq("id", b.id);
  }
  refresh();
  return okd;
}

export async function setBuilderActive(builderId: string, active: boolean): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(builderId)) return fail("Not allowed.");
  const { error } = await a.db.from("builders").update({ active, updated_at: now() }).eq("id", builderId);
  if (error) return fail(error.message);
  refresh();
  return okd;
}

export async function addKnowledge(builderId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const a = await admin();
  if (!a || !UUID.test(builderId)) return { ok: false, message: "VFDA admins only." };
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, message: "Choose a file." };
  const r = await extractText(file, 1_000_000); // large references (the Black Book) are retrieved by section, not sent whole
  if (!r.ok) return { ok: false, message: r.error };
  const source = form.get("source") === "claude_project" ? "claude_project" : "upload";
  const { error } = await a.db
    .from("knowledge_files")
    .insert({ builder_id: builderId, name: file.name.slice(0, 200), content: r.text, source, created_by: a.userId });
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: `${file.name} added (${r.text.length.toLocaleString()} characters).` };
}

export async function removeKnowledge(builderId: string, fileId: string): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(builderId) || !UUID.test(fileId)) return fail("Not allowed.");
  const { error } = await a.db.from("knowledge_files").delete().eq("id", fileId).eq("builder_id", builderId);
  if (error) return fail(error.message);
  refresh();
  return okd;
}

// "Import .docx from Claude Project": the document's text, for the prompt editor.
// Nothing is saved until the admin clicks Save.
export async function importPromptDoc(form: FormData): Promise<Result<{ name: string; text: string }>> {
  const a = await admin();
  if (!a) return fail("VFDA admins only.");
  const file = form.get("file");
  if (!(file instanceof File)) return fail("Choose a file.");
  const r = await extractText(file);
  if (!r.ok) return fail(r.error);
  return { ok: true, data: { name: file.name, text: r.text.slice(0, 60_000) } };
}

// Sends this office's inactivity alert now, marked TEST, whatever the days, so VFDA can see where it lands. Stores nothing.
export async function sendInactivityTest(clinicId: string): Promise<FormState> {
  const a = await admin();
  if (!a || !UUID.test(clinicId)) return { ok: false, message: "Not allowed." };
  const { data: clinic } = await a.db.from("clinics").select("id, name, created_at").eq("id", clinicId).single();
  if (!clinic) return { ok: false, message: "Clinic not found." };
  const doctors = await loadDoctors(a.db, clinicId);
  const { last, days } = quietSpell(doctors, clinic.created_at);
  const how = await dmVfda(inactivityMessage(clinic, doctors, days, last, true));
  return { ok: !how.startsWith("Not sent") && !how.startsWith("Private messages failed"), message: how };
}

// Training demo controls (clinic page). Each step clears the next mission so VFDA can walk through how the
// missions open. Reset puts the office back exactly as its real progress is.
export async function demoStep(clinicId: string, step: "m1" | "m2" | "m3" | "reset"): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId)) return fail("Not allowed.");
  const keys =
    // Clearing Mission 02 includes its readiness check, so the demo opens Mission 03.
    step === "m1" ? [DEMO_M1] : step === "m2" ? [DEMO_M1, ...STAGE2_KEYS, READINESS_KEY] : step === "m3" ? [DEMO_M1, ...STAGE2_KEYS, READINESS_KEY, ...STAGE3_KEYS, DEMO_QUIZ_KEY] : [];
  if (step === "reset") {
    const { error } = await a.db
      .from("clinic_steps")
      .delete()
      .eq("clinic_id", clinicId)
      .in("step_key", [DEMO_M1, DEMO_QUIZ_KEY, ...STAGE2_KEYS, READINESS_KEY, ...STAGE3_KEYS, ...SHADOW_KEYS]);
    if (error) return fail(error.message);
  } else {
    const { error } = await a.db
      .from("clinic_steps")
      .upsert(keys.map((k) => ({ clinic_id: clinicId, step_key: k, done_by: a.userId })), { onConflict: "clinic_id,step_key", ignoreDuplicates: true });
    if (error) return fail(error.message);
  }
  refresh();
  return okd;
}

// VFDA: one mission switch for this office. "demo-m1" is "1. Clear Mission 01" (undo it here); "open-m2" opens
// Missions 02 and 03 while Mission 01 keeps its real progress (returning offices).
export async function missionSwitchAction(clinicId: string, key: "demo-m1" | "open-m2", on: boolean): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId) || (key !== DEMO_M1 && key !== OPEN_M2)) return fail("Not allowed.");
  const { error } = on
    ? await a.db.from("clinic_steps").upsert({ clinic_id: clinicId, step_key: key, done_by: a.userId }, { onConflict: "clinic_id,step_key", ignoreDuplicates: true })
    : await a.db.from("clinic_steps").delete().eq("clinic_id", clinicId).eq("step_key", key);
  if (error) return fail(error.message);
  refresh();
  return okd;
}

// VFDA: hide (or show again) one VA's quiz results on this office's board. Nothing is deleted in the quiz app.
export async function hideVaAction(clinicId: string, key: string, hide: boolean): Promise<Result> {
  const a = await admin();
  if (!a || !UUID.test(clinicId) || !/^hide-va:.{1,200}$/.test(key)) return fail("Not allowed.");
  const { error } = hide
    ? await a.db.from("clinic_steps").upsert({ clinic_id: clinicId, step_key: key, done_by: a.userId }, { onConflict: "clinic_id,step_key", ignoreDuplicates: true })
    : await a.db.from("clinic_steps").delete().eq("clinic_id", clinicId).eq("step_key", key);
  if (error) return fail(error.message);
  refresh();
  return okd;
}
