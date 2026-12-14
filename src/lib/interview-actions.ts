"use server";

// The doctor's side of a builder: chat, upload a doc, build the card, edit it,
// push it to Trello. Every action re-checks who's calling and that the builder
// is open for their clinic (VFDA admins may act on any clinic's builder).

import { getCurrentUser } from "@/lib/auth";
import { loadClinicAccess, type BuilderAccess } from "@/lib/access";
import { aiErrorMessage, buildCard, checkScope, cleanCard, interviewTurn } from "@/lib/ai";
import { getKnowledge, type CardDraft, type Db, type Interview, type Message, type Quality } from "@/lib/builders";
import { cardHash, qualityPassed, runQualityCheck } from "@/lib/quality";
import { extractText } from "@/lib/extract";
import { appUrl, escapeHtml, postToSlack, sendEmail } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/server";
import { ensureInterview } from "@/lib/interviews";
import { answersOnSection, closingLine, currentSection, END, MAX_ANSWERS_PER_SECTION } from "@/lib/interview-flow";
import { getLists, pushCard, trelloConfigured, trelloPushEnabled } from "@/lib/trello";

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
export type ChatState = { messages: Message[]; sectionsDone: string[]; allDone: boolean; sopName: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const fail = (error: string) => ({ ok: false, error }) as const;
const now = () => new Date().toISOString();

type Ctx = { db: Db; userId: string; userName: string; isAdmin: boolean; clinicId: string; clinicName: string; entry: BuilderAccess; others: BuilderAccess[] };

// The caller, their clinic and this builder's access entry. Doctors: their own
// clinic only, and only if the builder isn't locked. Admins: any clinic.
async function authorize(slug: string, clinicId?: string): Promise<Ctx | { error: string }> {
  if (!SLUG.test(slug)) return { error: "Card not found." };
  const user = await getCurrentUser();
  if (!user?.role) return { error: "Please sign in again." };
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) return { error: "Clinic not found." };
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  if (!loaded) return { error: "Clinic not found." };
  const entry = loaded.access.find((a) => a.builder.slug === slug);
  if (!entry || !entry.version) return { error: "Card not found." };
  if (user.role === "doctor" && entry.status === "locked") return { error: "This card is locked. " + (entry.waitingOn ?? "") };
  return {
    db,
    userId: user.id,
    userName: user.fullName || user.email,
    isAdmin: user.role === "vfda_admin",
    clinicId: cid,
    clinicName: loaded.clinic.name,
    entry,
    others: loaded.access.filter((a) => a.builder.id !== entry.builder.id),
  };
}

const chatState = (i: Interview, total: number): ChatState => ({
  messages: i.messages,
  sectionsDone: i.sections_done,
  allDone: i.sections_done.length >= total,
  sopName: i.sop_name,
});

async function save(db: Db, id: string, patch: Record<string, unknown>) {
  const { error } = await db.from("interviews").update({ ...patch, updated_at: now() }).eq("id", id);
  if (error) throw new Error(error.message);
}

// One AI turn on top of `messages`, saved. Used by send and upload.
async function runTurn(ctx: Ctx, interview: Interview, messages: Message[], sop: { name: string | null; text: string | null }) {
  const v = ctx.entry.version!;
  const knowledge = await getKnowledge(ctx.db, ctx.entry.builder.id);
  // The card sets the pace: after MAX_ANSWERS_PER_SECTION answers on one section, close it and move on.
  const open = currentSection(v.sections, interview.sections_done);
  const wrapUp = open && answersOnSection(messages, open.key) >= MAX_ANSWERS_PER_SECTION ? { key: open.key, title: open.title } : null;
  const turn = await interviewTurn({
    builder: ctx.entry.builder,
    version: v,
    others: ctx.others.map((o) => ({ name: o.builder.name, scope: o.version?.scope ?? "" })),
    knowledge,
    sopName: sop.name,
    sopText: sop.text,
    messages,
    sectionsDone: interview.sections_done,
    wrapUp,
  });
  // A fixed end: once every section is done the builder says so and points to the card, whatever the model wrote.
  const hasCard = !!interview.card;
  const reply = turn.all_done && !/build my card|rebuild from my answers/i.test(turn.reply) ? `${turn.reply}\n\n${closingLine(hasCard)}` : turn.reply;
  const section = currentSection(v.sections, turn.sections_done)?.key ?? END;
  const next: Message[] = [...messages, { role: "assistant", text: reply, at: now(), section }];
  await save(ctx.db, interview.id, { messages: next, sections_done: turn.sections_done });
  return { messages: next, sectionsDone: turn.sections_done, allDone: turn.all_done, sopName: sop.name };
}

export async function sendMessage(slug: string, text: string, clinicId?: string): Promise<ActionResult<ChatState>> {
  const ctx = await authorize(slug, clinicId);
  if ("error" in ctx) return fail(ctx.error);
  const body = text.trim();
  if (!body) return fail("Type an answer first.");
  if (body.length > 8000) return fail("That's a lot at once. Send it in parts, or upload it as a document.");
  try {
    const interview = await ensureInterview(ctx.db, ctx.clinicId, ctx.entry, ctx.userId);
    const v = ctx.entry.version!;
    const messages: Message[] = [...interview.messages, { role: "user", text: body, at: now() }];

    // Layer 1: the scope check. Off-topic messages get a fixed answer and never reach the interview.
    const lastQuestion = [...interview.messages].reverse().find((m) => m.role === "assistant")?.text ?? "";
    const scope = await checkScope({
      scope: v.scope,
      lastQuestion,
      message: body,
      others: ctx.others.map((o) => ({ name: o.builder.name, scope: o.version?.scope ?? "" })),
    }).catch(() => ({ verdict: "answer" as const, builderName: null }));
    if (scope.verdict !== "answer") {
      const nextOpen = v.sections.find((s) => !interview.sections_done.includes(s.key));
      const back = nextOpen ? `Back to ${nextOpen.title.toLowerCase()}: ${nextOpen.question}` : 'You can click "Build my card" whenever you\'re ready.';
      const reply =
        scope.verdict === "other_builder"
          ? `That's covered by the ${scope.builderName} builder, so I'll leave it for that card. You'll find it on your cards page.\n\n${back}`
          : `That's outside what this builder covers. I only build your ${ctx.entry.builder.card_title} card. For anything else, ask your VFDA coach.\n\n${back}`;
      const next: Message[] = [...messages, { role: "assistant", text: reply, at: now(), kind: "redirect", section: nextOpen?.key ?? END }];
      await save(ctx.db, interview.id, { messages: next });
      return { ok: true, data: chatState({ ...interview, messages: next }, v.sections.length) };
    }

    // Layer 2: the interview itself, which also holds to its scope.
    const data = await runTurn(ctx, interview, messages, { name: interview.sop_name, text: interview.sop_text });
    return { ok: true, data };
  } catch (e) {
    console.error("sendMessage:", aiErrorMessage(e));
    return fail("Something went wrong on our side. Your answer wasn't lost: send it again in a moment.");
  }
}

export async function uploadDoc(slug: string, form: FormData, clinicId?: string): Promise<ActionResult<ChatState>> {
  const ctx = await authorize(slug, clinicId);
  if ("error" in ctx) return fail(ctx.error);
  const file = form.get("file");
  if (!(file instanceof File)) return fail("Choose a file first.");
  const extracted = await extractText(file);
  if (!extracted.ok) return fail(extracted.error);
  try {
    const interview = await ensureInterview(ctx.db, ctx.clinicId, ctx.entry, ctx.userId);
    const name = file.name.slice(0, 200);
    await save(ctx.db, interview.id, { sop_name: name, sop_text: extracted.text });
    const messages: Message[] = [
      ...interview.messages,
      { role: "user", text: `I uploaded my current document: ${name}`, at: now(), kind: "upload" },
    ];
    const data = await runTurn(ctx, interview, messages, { name, text: extracted.text });
    return { ok: true, data };
  } catch (e) {
    console.error("uploadDoc:", aiErrorMessage(e));
    return fail("The file was saved, but reading it took too long. Send any message and I'll pick it up.");
  }
}

export async function buildCardAction(slug: string, clinicId?: string): Promise<ActionResult<CardDraft>> {
  const ctx = await authorize(slug, clinicId);
  if ("error" in ctx) return fail(ctx.error);
  const interview = ctx.entry.interview;
  if (!interview || !interview.messages.some((m) => m.role === "user")) return fail("Answer a few questions first.");
  try {
    const card = await buildCard({
      builder: ctx.entry.builder,
      version: ctx.entry.version!,
      knowledge: await getKnowledge(ctx.db, ctx.entry.builder.id),
      sopName: interview.sop_name,
      sopText: interview.sop_text,
      messages: interview.messages,
    });
    await save(ctx.db, interview.id, { card });
    return { ok: true, data: card };
  } catch (e) {
    console.error("buildCard:", aiErrorMessage(e));
    return fail("Building the card didn't work this time. Try again in a minute.");
  }
}

export async function saveCardAction(slug: string, card: CardDraft, clinicId?: string): Promise<ActionResult<{ card: CardDraft; passed: boolean }>> {
  const ctx = await authorize(slug, clinicId);
  if ("error" in ctx) return fail(ctx.error);
  const interview = ctx.entry.interview;
  if (!interview) return fail("Start the interview first.");
  const clean = cleanCard({
    title: String(card?.title ?? ""),
    description: String(card?.description ?? ""),
    checklists: Array.isArray(card?.checklists)
      ? card.checklists.map((c) => ({ name: String(c?.name ?? ""), items: Array.isArray(c?.items) ? c.items.map(String) : [] }))
      : [],
  });
  if (!clean.title) return fail("The card needs a title.");
  await save(ctx.db, interview.id, { card: clean });
  return { ok: true, data: { card: clean, passed: qualityPassed({ card: clean, quality: interview.quality }) } };
}

// The completeness check, saved on the interview. Reuses a pass for the same card.
async function check(ctx: Ctx, interview: Interview & { card: CardDraft }): Promise<Quality> {
  if (qualityPassed(interview)) return interview.quality!;
  const quality = await runQualityCheck({
    builder: ctx.entry.builder,
    version: ctx.entry.version!,
    knowledge: await getKnowledge(ctx.db, ctx.entry.builder.id),
    interview,
  });
  await save(ctx.db, interview.id, { quality });
  return quality;
}

// A failed check goes back into the interview: the builder says what's missing,
// reopens those sections and asks about the first one.
async function sendBackToInterview(ctx: Ctx, interview: Interview, quality: Quality) {
  const v = ctx.entry.version!;
  const reopen = new Set(quality.issues.map((i) => i.key).filter((k): k is string => !!k));
  const sectionsDone = interview.sections_done.filter((k) => !reopen.has(k));
  const first = v.sections.find((s) => !sectionsDone.includes(s.key));
  const lines = [
    "Before this card is finished, your VA still needs more from you:",
    ...quality.issues.map((i) => `**${i.section}:** ${i.problem}`),
    ...(quality.invented.length ? [`**Lines I couldn't trace to your answers:** ${quality.invented.map((x) => `"${x}"`).join("; ")}. Tell me if they're right for your office, or what to use instead.`] : []),
    first ? `Let's start with ${first.title.toLowerCase()}: ${first.question}` : 'Answer the points above here, then click "Build my card" again.',
  ];
  const messages: Message[] = [...interview.messages, { role: "assistant", text: lines.join("\n\n"), at: now(), kind: "check", section: first?.key ?? END }];
  await save(ctx.db, interview.id, { messages, sections_done: sectionsDone });
}

// The office doesn't do most of this card: tell VFDA (Slack + email to every
// VFDA admin) so nobody has to go looking. Shown on the admin home page too.
async function alertVfdaReview(ctx: Ctx, slug: string, quality: Quality) {
  const link = `${appUrl()}/admin/clinics/${ctx.clinicId}/b/${slug}`;
  const card = ctx.entry.builder.card_title;
  void postToSlack(`:rotating_light: Needs VFDA review: *${card}* for *${ctx.clinicName}* (${ctx.userName}). ${quality.summary}\n${link}`);
  const { data } = await ctx.db.from("profiles").select("email").eq("role", "vfda_admin").is("deactivated_at", null);
  const subject = `Needs VFDA review: ${ctx.clinicName}, ${ctx.entry.builder.name}`;
  const text = `${ctx.userName} at ${ctx.clinicName} says their office doesn't do most of "${card}".\n\n${quality.summary}\n\nReview it and finish it with them: ${link}`;
  const html = `<p><strong>${escapeHtml(ctx.userName)}</strong> at <strong>${escapeHtml(ctx.clinicName)}</strong> says their office doesn't do most of <strong>${escapeHtml(card)}</strong>.</p><p>${escapeHtml(quality.summary)}</p><p><a href="${link}">Review the interview and card</a>. When it's settled, use <em>View as doctor</em> and <em>Finish anyway</em>.</p>`;
  await Promise.all(
    (data ?? []).filter((p) => p.email).map((p) => sendEmail(p.email, subject, html, text, `cb-review:${ctx.clinicId}:${slug}:${quality.card_hash}:${p.email}`)),
  );
}

export type FinishResult = { done: boolean; unlocked: string | null; quality: Quality };

// "Check & finish": the card must pass the completeness check, then it counts as
// done (auto-unlock), the same as a Trello push. VFDA admins may finish anyway.
export async function completeCardAction(slug: string, clinicId?: string, force = false): Promise<ActionResult<FinishResult>> {
  const ctx = await authorize(slug, clinicId);
  if ("error" in ctx) return fail(ctx.error);
  const interview = ctx.entry.interview;
  if (!interview?.card) return fail("Build the card first.");
  const card = interview.card;
  const last = interview.quality;
  // Same card as the last failed check: no new AI run.
  if (!force && last && !last.passed && last.card_hash === cardHash(card)) {
    const answeredSince = interview.messages.some((m) => m.role === "user" && m.at > last.at);
    if (answeredSince && !last.needs_review)
      return fail('You\'ve answered more since the last check, but the card hasn\'t changed. Click "Rebuild from my answers" first, then "Check & finish card".');
    if (!answeredSince) return { ok: true, data: { done: false, unlocked: null, quality: last } };
  }
  let quality: Quality;
  try {
    quality = await check(ctx, { ...interview, card });
  } catch (e) {
    console.error("checkCard:", aiErrorMessage(e));
    return fail("The completeness check didn't run this time. Try again in a minute.");
  }
  const admin = `${appUrl()}/admin/clinics/${ctx.clinicId}/b/${slug}`;
  if (!quality.passed) {
    if (!(force && ctx.isAdmin) && quality.needs_review && !quality.issues.length && !quality.invented.length) {
      const alreadyAlerted = last?.needs_review && last.card_hash === quality.card_hash;
      if (!alreadyAlerted) await alertVfdaReview(ctx, slug, quality);
      return { ok: true, data: { done: false, unlocked: null, quality } };
    }
    if (!(force && ctx.isAdmin)) {
      await sendBackToInterview(ctx, interview, quality);
      void postToSlack(
        `Card check not passed (${quality.issues.length + quality.invented.length} to fix): *${ctx.entry.builder.card_title}* for *${ctx.clinicName}* by ${ctx.userName}.\n${admin}`,
      );
      return { ok: true, data: { done: false, unlocked: null, quality } };
    }
    quality = { ...quality, passed: true, overridden_by: ctx.userName };
    await save(ctx.db, interview.id, { quality });
  }
  const first = interview.status !== "pushed";
  await save(ctx.db, interview.id, { status: "pushed", pushed_at: now(), pushed_by: ctx.userId });
  const loaded = await loadClinicAccess(ctx.db, ctx.clinicId);
  const idx = loaded?.access.findIndex((a) => a.builder.id === ctx.entry.builder.id) ?? -1;
  const next = idx >= 0 ? loaded!.access[idx + 1] : undefined;
  const before = ctx.others.find((o) => o.builder.id === next?.builder.id);
  const unlocked = first && next && next.status !== "locked" && before?.status === "locked" ? next.builder.name : null;
  if (first)
    void postToSlack(
      `Card finished${quality.overridden_by ? ` (check overridden by ${quality.overridden_by})` : ""}: *${ctx.entry.builder.card_title}* for *${ctx.clinicName}* by ${ctx.userName}.\nTranscript and card: ${admin}`,
    );
  return { ok: true, data: { done: true, unlocked, quality } };
}

export async function listTrelloLists(slug: string, clinicId?: string): Promise<ActionResult<{ id: string; name: string }[]>> {
  const ctx = await authorize(slug, clinicId);
  if ("error" in ctx) return fail(ctx.error);
  if (!trelloPushEnabled()) return fail("push-off");
  const { data: clinic } = await ctx.db.from("clinics").select("trello_board_id").eq("id", ctx.clinicId).single();
  if (!clinic?.trello_board_id) return fail("VFDA hasn't linked your Trello board yet.");
  if (!trelloConfigured()) return fail("Trello isn't connected yet. VFDA has been told.");
  try {
    return { ok: true, data: await getLists(clinic.trello_board_id) };
  } catch (e) {
    return fail(`Couldn't load your Trello lists: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function pushCardAction(
  slug: string,
  listId: string,
  clinicId?: string,
): Promise<ActionResult<{ url: string; updated: boolean; unlocked: string | null }>> {
  const ctx = await authorize(slug, clinicId);
  if ("error" in ctx) return fail(ctx.error);
  const interview = ctx.entry.interview;
  if (!interview?.card) return fail("Build the card first.");
  if (!trelloPushEnabled()) return fail("Pushing to Trello is coming soon. Download your card as a PDF for now.");
  if (!qualityPassed(interview)) {
    const q = await check(ctx, { ...interview, card: interview.card }).catch(() => null);
    if (!q?.passed) return fail('This card hasn\'t passed the completeness check yet. Click "Check & finish" to see what\'s missing.');
  }
  if (!/^[a-f0-9]{24}$/i.test(listId)) return fail("Pick a list on your board.");
  const { data: clinic } = await ctx.db.from("clinics").select("trello_board_id").eq("id", ctx.clinicId).single();
  if (!clinic?.trello_board_id) return fail("VFDA hasn't linked your Trello board yet.");
  try {
    const lists = await getLists(clinic.trello_board_id);
    if (!lists.some((l) => l.id === listId)) return fail("That list isn't on your board anymore. Reload and pick again.");
    const result = await pushCard({
      boardId: clinic.trello_board_id,
      listId,
      existingCardId: interview.trello_card_id,
      card: interview.card,
      coverColor: ctx.entry.builder.label_color,
    });
    const firstPush = interview.status !== "pushed";
    await save(ctx.db, interview.id, {
      status: "pushed",
      trello_card_id: result.id,
      trello_card_url: result.url,
      pushed_at: now(),
      pushed_by: ctx.userId,
    });

    // What this push unlocked (auto mode): the next builder, if it was locked only because of this one.
    const loaded = await loadClinicAccess(ctx.db, ctx.clinicId);
    const idx = loaded?.access.findIndex((a) => a.builder.id === ctx.entry.builder.id) ?? -1;
    const next = idx >= 0 ? loaded!.access[idx + 1] : undefined;
    const before = ctx.others.find((o) => o.builder.id === next?.builder.id);
    const unlocked = firstPush && next && next.status !== "locked" && before?.status === "locked" ? next.builder.name : null;

    void postToSlack(
      `${firstPush ? "New card pushed" : "Card updated"}: *${ctx.entry.builder.card_title}* for *${ctx.clinicName}* by ${ctx.userName}.\n${result.url}\nTranscript: ${appUrl()}/admin/clinics/${ctx.clinicId}/b/${slug}`,
    );
    return { ok: true, data: { url: result.url, updated: result.updated, unlocked } };
  } catch (e) {
    console.error("pushCard:", e);
    return fail(`Pushing to Trello didn't work: ${e instanceof Error ? e.message : String(e)}`);
  }
}
