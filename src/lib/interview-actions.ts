"use server";

// The doctor's side of a builder: chat, upload a doc, build the card, edit it,
// push it to Trello. Every action re-checks who's calling and that the builder
// is open for their clinic (VFDA admins may act on any clinic's builder).

import { getCurrentUser } from "@/lib/auth";
import { loadClinicAccess, nextCore, resolveEntry, runNoun, sopKey, sopTitle, type BuilderAccess } from "@/lib/access";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { aiErrorMessage, aiServiceDown, buildCard, buildPlan, checkScope, cleanCard, cleanPlan, draftKickoffEmail, interviewTurn, plannerTurn, type PracticeContext } from "@/lib/ai";
import { KICKOFF_EMAIL_SLUG, KICKOFF_EMAIL_TEMPLATE, type KickoffEmail, withoutEmailSection } from "@/lib/kickoff-email";
import { loadDeadDrop, withDeadDrop, type DeadDropDoc } from "@/lib/dead-drop";
import { BUILT_CARDS, getTemplate, templateKnowledge } from "@/lib/card-templates";
import { getKnowledge, isChat, isCore, isPlanner, isSafehouse, type CardDraft, type Db, type Interview, type Message, type Quality } from "@/lib/builders";
import { cardHash, QUALITY_RULES, qualityPassed, runQualityCheck } from "@/lib/quality";
import { extractText } from "@/lib/extract";
import { appUrl, dmVfda, escapeHtml, postToSlack, sendEmail } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/server";
import { createSop, ensureInterview } from "@/lib/interviews";
import { isSealed, sealedKey } from "@/lib/steps";
import { SCRIPTS_SLUG, withScriptLinks } from "@/lib/vfda-scripts";
import { canPushToTrello, findCardByName, getLists, getListsWith, pushCard, trelloConfigured } from "@/lib/trello";
import { findList } from "@/lib/trello-lists";

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
export type ChatState = { messages: Message[]; sectionsDone: string[]; allDone: boolean; sopName: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string) => ({ ok: false, error }) as const;
const now = () => new Date().toISOString();

type Ctx = {
  db: Db;
  userId: string;
  userName: string;
  isAdmin: boolean;
  clinicId: string;
  clinicName: string;
  entry: BuilderAccess; // this card (for a repeatable builder: this one SOP)
  others: BuilderAccess[]; // the other builders
  all: BuilderAccess[];
  deadDrop: DeadDropDoc[]; // the clinic's Dead Drop files (not for planners)
};

// The caller, their clinic and this card's access entry. `slug` is the card key
// ("slug", or "slug~N" for one SOP). Doctors: their own clinic only, and only if
// the builder isn't locked. Admins: any clinic.
// allowSealed: pushing to Trello doesn't change a sealed card, so it's allowed after the field manual is out.
async function authorize(slug: string, clinicId?: string, allowSealed = false): Promise<Ctx | { error: string }> {
  const user = await getCurrentUser();
  if (!user?.role) return { error: "Please sign in again." };
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) return { error: "Clinic not found." };
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  if (!loaded) return { error: "Clinic not found." };
  const entry = resolveEntry(loaded.access, slug);
  if (!entry || !entry.version) return { error: "Card not found." };
  if (user.role === "doctor" && entry.status === "locked") return { error: "This card is locked. " + (entry.waitingOn ?? "") };
  if (!allowSealed && user.role === "doctor" && isCore(entry.builder) && entry.interview?.card && (await isSealed(db, cid, entry.builder.slug)))
    return { error: "This operation is cleared and locked. Need a change? Ask your VFDA coach to reopen it." };
  return {
    db,
    userId: user.id,
    userName: user.fullName || user.email,
    isAdmin: user.role === "vfda_admin",
    clinicId: cid,
    clinicName: loaded.clinic.name,
    entry,
    others: loaded.access.filter((a) => a.builder.id !== entry.builder.id),
    all: loaded.access,
    deadDrop: isPlanner(entry.builder) ? [] : await loadDeadDrop(db, cid),
  };
}

// This practice's other cards (same clinic only), for the Master Interviewer's continuity rule.
// What to call this card in Slack and emails: the SOP's own title for an SOP.
const cardName = (ctx: Ctx) =>
  ctx.entry.builder.repeatable && ctx.entry.interview
    ? `${ctx.entry.builder.name}: ${sopTitle(ctx.entry.interview, runNoun(ctx.entry.builder))}`
    : ctx.entry.builder.card_title;

// Core cards and SOPs alike; never the card being worked on.
// The office notebook: what this office has given on its other cards, in any order. Built cards as they are;
// cards not built yet as the facts captured from their answers so far; plus facts said elsewhere for this card.
const practiceOf = (ctx: Ctx): PracticeContext => {
  const rows = ctx.all
    .filter((a) => !isPlanner(a.builder)) // monthly plans aren't practice facts
    .flatMap((a) => (a.builder.repeatable ? a.sops : a.interview ? [a.interview] : []).map((i) => ({ a, i })));
  const names = [ctx.entry.builder.name, ctx.entry.builder.card_title].map((n) => n.toLowerCase());
  const forThisCard = rows
    .filter(({ i }) => i.id !== ctx.entry.interview?.id)
    .flatMap(({ a, i }) =>
      i.messages.flatMap((m) =>
        (m.saved ?? [])
          .filter((x) => names.some((n) => n.includes(x.card.toLowerCase()) || x.card.toLowerCase().includes(n)))
          .map((x) => ({ fact: x.fact, from: a.builder.repeatable ? a.builder.name : a.builder.card_title })),
      ),
    )
    .slice(0, 40);
  return {
    practiceName: ctx.clinicName,
    prior: rows
      .filter(({ i }) => i.id !== ctx.entry.interview?.id)
      .map(({ a, i }) => ({
        assignment: a.builder.repeatable ? `${a.builder.name}: ${i.card?.title ?? `SOP ${i.seq}`}` : a.builder.card_title,
        // Safehouse cards skip "Check & finish": once pushed to Trello (or the step is done) they're final, not drafts.
        confirmed: !!i.card && (qualityPassed(i) || (isSafehouse(a.builder) && (!!i.trello_card_url || a.status === "pushed"))),
        card: i.card ?? undefined,
        // Safehouse debriefs have no captured facts: use the doctor's own answers until the card is built.
        notes: i.card
          ? undefined
          : isSafehouse(a.builder)
            ? i.messages.filter((m) => m.role === "user" && m.kind !== "upload").map((m) => m.text).slice(-20)
            : i.messages.flatMap((m) => m.captured ?? []).slice(-60),
        safehouse: isSafehouse(a.builder),
      }))
      .filter((p) => p.card || p.notes?.length),
    forThisCard,
    safehouseFirst: isSafehouse(ctx.entry.builder),
  };
};

// Every document the office has given: its Dead Drop plus SOPs uploaded to its other cards.
const officeDocs = (ctx: Ctx): DeadDropDoc[] => [
  ...ctx.deadDrop,
  ...ctx.all
    .filter((a) => !isPlanner(a.builder))
    .flatMap((a) => (a.builder.repeatable ? a.sops : a.interview ? [a.interview] : []).map((i) => ({ a, i })))
    .filter(({ i }) => i.id !== ctx.entry.interview?.id && (i.sop_text ?? "").trim().length > 50)
    .map(({ a, i }) => ({
      id: i.id,
      name: i.sop_name ?? "upload",
      text: i.sop_text!,
      created_at: i.updated_at,
      label: `Other card's SOP (${a.builder.repeatable ? a.builder.name : a.builder.card_title})`,
    })),
];

// "Start a new SOP" on a repeatable builder: creates it and opens its interview.
export async function startSopAction(slug: string, clinicId: string | undefined, base: string) {
  const user = await getCurrentUser();
  if (!user?.role) redirect("/login");
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) redirect("/");
  if (base !== "/doctor" && base !== `/admin/clinics/${cid}/doctor-view`) redirect("/");
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  const entry = loaded?.access.find((a) => a.builder.slug === slug);
  if (!entry?.builder.repeatable || !entry.version || (entry.status === "locked" && user.role === "doctor")) redirect(base);
  const seq = await createSop(db, cid, entry, user.id);
  redirect(`${base}/b/${sopKey(slug, seq)}`);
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

// The builder's knowledge files, plus (Mission 02) VFDA's Trello template for the step's card.
async function knowledgeOf(ctx: Ctx) {
  const knowledge = await getKnowledge(ctx.db, ctx.entry.builder.id);
  if (!isSafehouse(ctx.entry.builder) || !BUILT_CARDS.has(ctx.entry.builder.slug)) return knowledge;
  const t = await getTemplate(ctx.db, ctx.entry.builder.slug);
  return t ? [templateKnowledge(t), ...knowledge] : knowledge;
}

// The card's own upload plus the clinic's Dead Drop.
function docsOf(ctx: Ctx, i: Interview) {
  const d = withDeadDrop({ name: i.sop_name, text: i.sop_text }, officeDocs(ctx));
  return { sopName: d.name, sopText: d.text };
}

// One AI turn on top of `messages`, saved. Used by send and upload.
// Messages the scope check already answered with a redirect, and that redirect, are left out of what the
// interviewer sees. Otherwise it answers them a turn late, right after the doctor's next real answer.
function withoutRedirected(messages: Message[]): Message[] {
  return messages.filter((m, i) => m.kind !== "redirect" && !(m.role === "user" && messages[i + 1]?.kind === "redirect"));
}

async function runTurn(ctx: Ctx, interview: Interview, messages: Message[], own: { name: string | null; text: string | null }) {
  const v = ctx.entry.version!;
  const sop = withDeadDrop(own, officeDocs(ctx));
  const knowledge = await knowledgeOf(ctx);
  if (isChat(ctx.entry.builder)) {
    // Planners and safehouse debriefs: a free-flowing chat, no sections to tick off.
    const reply = await plannerTurn({
      builder: ctx.entry.builder,
      version: v,
      knowledge,
      practice: practiceOf(ctx),
      sopName: sop.name,
      sopText: sop.text,
      messages,
    });
    const next: Message[] = [...messages, { role: "assistant", text: reply, at: now() }];
    await save(ctx.db, interview.id, { messages: next });
    return { messages: next, sectionsDone: interview.sections_done, allDone: false, sopName: own.name };
  }
  const turn = await interviewTurn({
    builder: ctx.entry.builder,
    version: v,
    others: ctx.others.map((o) => ({ name: o.builder.name, scope: o.version?.scope ?? "" })),
    knowledge,
    practice: practiceOf(ctx),
    sopName: sop.name,
    sopText: sop.text,
    messages: withoutRedirected(messages),
    sectionsDone: interview.sections_done,
    pushToTrello: canPushToTrello(ctx.entry.builder),
  });
  const conflicts = (turn.conflicts ?? []).filter((c) => c.card?.trim() && c.conflict?.trim()).slice(0, 3);
  if (conflicts.length)
    await dmVfda(
      `Conflict with a finished card at *${ctx.clinicName}* (${ctx.entry.builder.card_title}):\n${conflicts.map((c) => `• ${c.card}: ${c.conflict}`).join("\n")}\nCheck with the doctor; reopen the finished card if it needs the change. ${appUrl()}/admin/clinics/${ctx.clinicId}/doctor-view`,
    ).catch(() => {});
  const captured = (turn.captured ?? []).map((c) => c.trim()).filter(Boolean).slice(0, 6);
  const saved = (turn.saved_for_later ?? []).filter((x) => x.fact?.trim() && x.card?.trim()).slice(0, 3);
  const next: Message[] = [
    ...messages,
    { role: "assistant", text: turn.reply, at: now(), ...(captured.length ? { captured } : {}), ...(saved.length ? { saved } : {}) },
  ];
  await save(ctx.db, interview.id, { messages: next, sections_done: turn.sections_done });
  return { messages: next, sectionsDone: turn.sections_done, allDone: turn.all_done, sopName: own.name };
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

    // Planners and safehouse debriefs hold to their own scope; no separate check.
    if (isChat(ctx.entry.builder)) return { ok: true, data: await runTurn(ctx, interview, messages, { name: interview.sop_name, text: interview.sop_text }) };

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
          : `That's outside what this builder covers. I only build your ${cardName(ctx)} card. For anything else, ask your VFDA coach.\n\n${back}`;
      const next: Message[] = [...messages, { role: "assistant", text: reply, at: now(), kind: "redirect" }];
      await save(ctx.db, interview.id, { messages: next });
      return { ok: true, data: chatState({ ...interview, messages: next }, v.sections.length) };
    }

    // Layer 2: the interview itself, which also holds to its scope.
    const data = await runTurn(ctx, interview, messages, { name: interview.sop_name, text: interview.sop_text });
    return { ok: true, data };
  } catch (e) {
    console.error("sendMessage:", aiErrorMessage(e));
    // VFDA admins see the reason, so a failing card can be fixed without the server logs.
    const why = ctx.isAdmin ? ` (VFDA only: ${aiErrorMessage(e).slice(0, 300)})` : "";
    if (aiServiceDown(e)) {
      // Billing, key or quota: every clinic is blocked, so tell VFDA right away (at most once an hour).
      await alertServiceDown(aiErrorMessage(e));
      return fail(`Our AI service is down right now and VFDA has been told. Your answer wasn't lost: try again later today.${why}`);
    }
    return fail(`Something went wrong on our side. Your answer wasn't lost: send it again in a moment.${why}`);
  }
}

let lastDownAlert = 0;
async function alertServiceDown(reason: string) {
  if (Date.now() - lastDownAlert < 60 * 60 * 1000) return;
  lastDownAlert = Date.now();
  await dmVfda(`:rotating_light: The AI service is failing for every clinic (billing, key or quota). Doctors can't send interview answers until it's fixed.\n${reason.slice(0, 300)}`).catch((e) => console.error("alertServiceDown:", e));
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
  // Mission 02 steps with a Trello card: build the office's card from VFDA's template (same writer as the core cards).
  // Like the other debriefs, the step's download is done once it's built.
  const template = isSafehouse(ctx.entry.builder) && BUILT_CARDS.has(ctx.entry.builder.slug) ? await getTemplate(ctx.db, ctx.entry.builder.slug) : null;
  if (template) {
    try {
      // C-4: the welcome email is written alongside the card, so it's waiting under the card (and in Mission 03) without a
      // second button. If it fails, the card still builds and the panel writes the email when it opens.
      const emailing =
        ctx.entry.builder.slug === KICKOFF_EMAIL_SLUG
          ? draftKickoffEmail({ template: KICKOFF_EMAIL_TEMPLATE, messages: interview.messages, practice: practiceOf(ctx), card: interview.card }).catch((e) => {
              console.error("kickoffEmail (with card):", aiErrorMessage(e));
              return null;
            })
          : Promise.resolve(null);
      const built = await buildCard({
        builder: { ...ctx.entry.builder, card_title: template.name },
        version: ctx.entry.version!,
        knowledge: [templateKnowledge(template), ...(await getKnowledge(ctx.db, ctx.entry.builder.id))],
        practice: practiceOf(ctx),
        ...docsOf(ctx, interview),
        messages: interview.messages,
      });
      // B-1: VFDA's master scripts are always linked on the office's card.
      const card =
        ctx.entry.builder.slug === SCRIPTS_SLUG
          ? { ...built, description: withScriptLinks(built.description) }
          : ctx.entry.builder.slug === KICKOFF_EMAIL_SLUG
            ? { ...built, description: withoutEmailSection(built.description), checklists: built.checklists.filter((c) => !/welcome email/i.test(c.name)) }
            : built;
      const first = !interview.card;
      const drafted = await emailing;
      const messages: Message[] | undefined = drafted
        ? [...interview.messages.filter((m) => m.kind !== "email"), { role: "assistant", kind: "email", text: JSON.stringify({ ...drafted, at: now() }), at: now() }]
        : undefined;
      await save(ctx.db, interview.id, { card, status: "pushed", pushed_at: interview.pushed_at ?? now(), pushed_by: ctx.userId, ...(messages ? { messages } : {}) });
      if (first)
        void postToSlack(`Safehouse card built: *${ctx.entry.builder.name}: ${card.title}* for *${ctx.clinicName}* by ${ctx.userName}.\nTranscript and card: ${appUrl()}/admin/clinics/${ctx.clinicId}/b/${slug}`);
      return { ok: true, data: card };
    } catch (e) {
      console.error("buildCard (safehouse):", aiErrorMessage(e));
      return fail("Building the card didn't work this time. Try again in a minute.");
    }
  }
  if (isChat(ctx.entry.builder)) {
    try {
      const plan = await buildPlan({ builder: ctx.entry.builder, version: ctx.entry.version!, messages: interview.messages, practice: practiceOf(ctx) });
      const first = interview.status !== "pushed";
      // A plan is done once it's built: it ends as a PDF, with no completeness check.
      await save(ctx.db, interview.id, { card: plan, status: "pushed", pushed_at: now(), pushed_by: ctx.userId });
      if (first)
        void postToSlack(
          `${isSafehouse(ctx.entry.builder) ? "Safehouse setup PDF built" : "Plan built"}: *${ctx.entry.builder.name}: ${plan.title}* for *${ctx.clinicName}* by ${ctx.userName}.\nTranscript and plan: ${appUrl()}/admin/clinics/${ctx.clinicId}/b/${slug}`,
        );
      return { ok: true, data: plan };
    } catch (e) {
      console.error("buildPlan:", aiErrorMessage(e));
      return fail("Building the plan didn't work this time. Try again in a minute.");
    }
  }
  try {
    const card = await buildCard({
      builder: ctx.entry.builder,
      version: ctx.entry.version!,
      knowledge: await getKnowledge(ctx.db, ctx.entry.builder.id),
      practice: practiceOf(ctx),
      ...docsOf(ctx, interview),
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
  const clean = (isChat(ctx.entry.builder) ? cleanPlan : cleanCard)({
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
  const docs = docsOf(ctx, interview);
  const quality = await runQualityCheck({
    builder: ctx.entry.builder,
    version: ctx.entry.version!,
    knowledge: await getKnowledge(ctx.db, ctx.entry.builder.id),
    // The check reads the Dead Drop too, so answers it covers count.
    interview: { ...interview, sop_name: docs.sopName, sop_text: docs.sopText },
    practice: practiceOf(ctx),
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
    "Before this card is finished, I need a bit more from you. Rough answers are fine: VFDA helps with the rest.",
    ...quality.issues.map((i) => `**${i.section}:** ${i.problem}`),
    ...(quality.invented.length ? [`**Lines I couldn't trace to your answers:** ${quality.invented.map((x) => `"${x}"`).join("; ")}. Tell me if they're right for your office, or what to use instead.`] : []),
    first ? `Let's start with ${first.title.toLowerCase()}: ${first.question}` : 'Answer the points above here, then click "Build my card" again.',
  ];
  const messages: Message[] = [...interview.messages, { role: "assistant", text: lines.join("\n\n"), at: now(), kind: "check" }];
  await save(ctx.db, interview.id, { messages, sections_done: sectionsDone });
}

// Tell VFDA (Slack + email to every VFDA admin) so nobody has to go looking.
// Both cases also show on the admin home page.
//  - review: the office doesn't do / needs help with most of the card, so the doctor can't finish alone.
//  - critical: the check found critical gaps under the VFDA Mandatory Standards (the card can still finish).
async function alertVfda(ctx: Ctx, slug: string, quality: Quality, kind: "review" | "critical") {
  const link = `${appUrl()}/admin/clinics/${ctx.clinicId}/b/${slug}`;
  const card = cardName(ctx);
  const what =
    kind === "review"
      ? quality.summary
      : `Critical gaps under the VFDA Mandatory Standards: ${(quality.critical ?? []).join("; ")}. Resolve before implementing the affected procedures.`;
  const head = kind === "review" ? "Needs VFDA review" : "Critical gaps flagged";
  void postToSlack(`:rotating_light: ${head}: *${card}* for *${ctx.clinicName}* (${ctx.userName}). ${what}\n${link}`);
  const { data } = await ctx.db.from("profiles").select("email").eq("role", "vfda_admin").is("deactivated_at", null);
  const subject = `${head}: ${ctx.clinicName}, ${ctx.entry.builder.name}`;
  const text = `${ctx.userName} at ${ctx.clinicName}, "${card}".\n\n${what}\n\nReview the interview and card: ${link}`;
  const html = `<p><strong>${escapeHtml(ctx.userName)}</strong> at <strong>${escapeHtml(ctx.clinicName)}</strong>, <strong>${escapeHtml(card)}</strong>.</p><p>${escapeHtml(what)}</p><p><a href="${link}">Review the interview and card</a>.${kind === "review" ? " When it's settled, use <em>View as doctor</em> and <em>Finish anyway</em>." : ""}</p>`;
  await Promise.all(
    (data ?? []).filter((p) => p.email).map((p) => sendEmail(p.email, subject, html, text, `cb-${kind}:${ctx.clinicId}:${slug}:${quality.card_hash}:${p.email}`)),
  );
}

export type FinishResult = { done: boolean; unlocked: string | null; quality: Quality };

// "Check & finish": the card must pass the completeness check, then it counts as
// done (auto-unlock), the same as a Trello push. VFDA admins may finish anyway.
export async function completeCardAction(slug: string, clinicId?: string, force = false): Promise<ActionResult<FinishResult>> {
  const ctx = await authorize(slug, clinicId);
  if ("error" in ctx) return fail(ctx.error);
  const interview = ctx.entry.interview;
  if (isChat(ctx.entry.builder)) return fail("This doesn't need a check: download the PDF.");
  if (!interview?.card) return fail("Build the card first.");
  const card = interview.card;
  const last = interview.quality;
  // Same card as the last failed check: no new AI run.
  if (!force && last && !last.passed && last.card_hash === cardHash(card) && last.rules === QUALITY_RULES) {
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
  if (quality.critical?.length && !(last?.critical?.length && last.card_hash === quality.card_hash)) await alertVfda(ctx, slug, quality, "critical");
  if (!quality.passed) {
    if (!(force && ctx.isAdmin) && quality.needs_review && !quality.issues.length && !quality.invented.length) {
      const alreadyAlerted = last?.needs_review && last.card_hash === quality.card_hash;
      if (!alreadyAlerted) await alertVfda(ctx, slug, quality, "review");
      return { ok: true, data: { done: false, unlocked: null, quality } };
    }
    if (!(force && ctx.isAdmin)) {
      await sendBackToInterview(ctx, interview, quality);
      void postToSlack(
        `Card check not passed (${quality.issues.length + quality.invented.length} to fix): *${cardName(ctx)}* for *${ctx.clinicName}* by ${ctx.userName}.\n${admin}`,
      );
      return { ok: true, data: { done: false, unlocked: null, quality } };
    }
    quality = { ...quality, passed: true, overridden_by: ctx.userName };
    await save(ctx.db, interview.id, { quality });
  }
  const first = interview.status !== "pushed";
  await save(ctx.db, interview.id, { status: "pushed", pushed_at: now(), pushed_by: ctx.userId });
  const loaded = await loadClinicAccess(ctx.db, ctx.clinicId);
  const next = ctx.entry.builder.repeatable || !loaded ? null : nextCore(loaded.access, ctx.entry.builder.id);
  const before = ctx.others.find((o) => o.builder.id === next?.builder.id);
  const unlocked = first && next && next.status !== "locked" && before?.status === "locked" ? next.builder.name : null;
  if (first)
    void postToSlack(
      `Card finished${quality.overridden_by ? ` (check overridden by ${quality.overridden_by})` : ""}: *${cardName(ctx)}* for *${ctx.clinicName}* by ${ctx.userName}.${quality.conflicts?.length ? `\nAnswers that don't match:\n${quality.conflicts.map((n) => `• ${n}`).join("\n")}` : ""}${quality.notes?.length ? `\n${quality.notes.length} note${quality.notes.length === 1 ? "" : "s"} for VFDA:\n${quality.notes.map((n) => `• ${n}`).join("\n")}` : ""}\nTranscript and card: ${admin}`,
    );
  return { ok: true, data: { done: true, unlocked, quality } };
}

export async function listTrelloLists(slug: string, clinicId?: string): Promise<ActionResult<{ id: string; name: string }[]>> {
  const ctx = await authorize(slug, clinicId, true);
  if ("error" in ctx) return fail(ctx.error);
  if (!canPushToTrello(ctx.entry.builder)) return fail("push-off");
  const { data: clinic } = await ctx.db.from("clinics").select("trello_board_id").eq("id", ctx.clinicId).single();
  if (!clinic?.trello_board_id) return fail("VFDA hasn't linked your Trello board yet.");
  if (!trelloConfigured()) return fail("Trello isn't connected yet. VFDA has been told.");
  try {
    return { ok: true, data: await getListsWith(clinic.trello_board_id, ctx.entry.builder.default_list ?? "") };
  } catch (e) {
    return fail(`Couldn't load your Trello lists: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function pushCardAction(
  slug: string,
  listId: string,
  clinicId?: string,
): Promise<ActionResult<{ url: string; updated: boolean; unlocked: string | null; coverIssue: string | null }>> {
  const ctx = await authorize(slug, clinicId, true);
  if ("error" in ctx) return fail(ctx.error);
  const interview = ctx.entry.interview;
  if (!interview?.card) return fail("Build the card first.");
  if (!canPushToTrello(ctx.entry.builder)) return fail(isChat(ctx.entry.builder) ? "This finishes as a PDF, not a Trello card." : "This card finishes as a PDF. Download it from this page.");
  // Safehouse debriefs have no completeness check (the doctor reviews the PDF); core cards must pass it first.
  if (!isSafehouse(ctx.entry.builder) && !qualityPassed(interview)) {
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
      // Mission 02: the office's board is a copy of VFDA's, so the step's card is already there (mostly blank).
      // The first push fills that card instead of adding a second one.
      existingCardId:
        interview.trello_card_id ??
        (isSafehouse(ctx.entry.builder) ? await findCardByName(clinic.trello_board_id, interview.card.title).catch(() => null) : null),
      card: interview.card,
      coverColor: ctx.entry.builder.label_color,
    });
    const firstPush = !interview.trello_card_id;
    await save(ctx.db, interview.id, {
      status: "pushed",
      trello_card_id: result.id,
      trello_card_url: result.url,
      pushed_at: now(),
      pushed_by: ctx.userId,
    });

    // What this push unlocked (auto mode): the next builder, if it was locked only because of this one.
    const loaded = await loadClinicAccess(ctx.db, ctx.clinicId);
    const next = ctx.entry.builder.repeatable || isSafehouse(ctx.entry.builder) || !loaded ? null : nextCore(loaded.access, ctx.entry.builder.id);
    const before = ctx.others.find((o) => o.builder.id === next?.builder.id);
    const unlocked = firstPush && next && next.status !== "locked" && before?.status === "locked" ? next.builder.name : null;

    void postToSlack(
      `${firstPush ? "New card pushed" : "Card updated"}: *${cardName(ctx)}* for *${ctx.clinicName}* by ${ctx.userName}.\n${result.url}\nTranscript: ${appUrl()}/admin/clinics/${ctx.clinicId}/b/${slug}`,
    );
    return { ok: true, data: { url: result.url, updated: result.updated, unlocked, coverIssue: result.coverIssue ? `Pushed, but the card color didn't stick (${result.coverIssue}).` : null } };
  } catch (e) {
    console.error("pushCard:", e);
    return fail(`Pushing to Trello didn't work: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// VFDA reopens a cleared, locked operation so the doctor can change it again.
export async function reopenCardAction(slug: string, clinicId: string, back: string) {
  const user = await getCurrentUser();
  if (user?.role !== "vfda_admin" || !UUID.test(clinicId)) redirect(back);
  await createAdminClient().from("clinic_steps").delete().eq("clinic_id", clinicId).in("step_key", [sealedKey(slug), `clearance-req:${slug}`]);
  revalidatePath(back);
  redirect(back);
}

// The doctor asks VFDA to reopen a sealed operation: a private Slack message to VFDA, once a day per card.
export async function requestClearanceAction(slug: string, back: string, testClinicId?: string) {
  const user = await getCurrentUser();
  const db = createAdminClient();
  // VFDA in View as doctor: sends the same message marked TEST, so you can see where it lands. Stores nothing.
  if (user?.role === "vfda_admin" && testClinicId && UUID.test(testClinicId)) {
    const [{ data: clinic }, { data: builder }] = await Promise.all([
      db.from("clinics").select("name").eq("id", testClinicId).single(),
      db.from("builders").select("name").eq("slug", slug).maybeSingle(),
    ]);
    await dmVfda(
      `[TEST, sent from admin] Clearance request: *${clinic?.name ?? "A clinic"}* (doctor) asks to reopen *${builder?.name ?? slug}*.\nReopen it here: ${appUrl()}/admin/clinics/${testClinicId}/doctor-view/b/${slug}`,
    );
    redirect(`${back}?requested=1`);
  }
  if (user?.role !== "doctor" || !user.clinicId) redirect(back);
  const key = `clearance-req:${slug}`;
  const { data: prev } = await db.from("clinic_steps").select("done_at").eq("clinic_id", user.clinicId).eq("step_key", key).maybeSingle();
  const recent = prev?.done_at && Date.now() - new Date(prev.done_at as string).getTime() < 24 * 3600 * 1000;
  if (!recent) {
    const [{ data: clinic }, { data: builder }] = await Promise.all([
      db.from("clinics").select("name").eq("id", user.clinicId).single(),
      db.from("builders").select("name").eq("slug", slug).maybeSingle(),
    ]);
    await db.from("clinic_steps").upsert({ clinic_id: user.clinicId, step_key: key, done_at: now(), done_by: user.id }, { onConflict: "clinic_id,step_key" });
    await dmVfda(
      `Clearance request: *${clinic?.name ?? "A clinic"}* (${user.fullName || user.email}) asks to reopen *${builder?.name ?? slug}*.\nReopen it here: ${appUrl()}/admin/clinics/${user.clinicId}/doctor-view/b/${slug}`,
    );
  }
  revalidatePath(back);
  redirect(`${back}?requested=1`);
}

// Sealed operation that never made it to Trello (field manual downloaded first): push it to the builder's
// default list from the sealed page, no reopen needed.
export async function pushSealedAction(slug: string, back: string, clinicId?: string) {
  const r = await listTrelloLists(slug, clinicId);
  if (!r.ok || !r.data.length) redirect(`${back}?push=failed`);
  const lists = r.data;
  const ctx = await authorize(slug, clinicId, true);
  if ("error" in ctx) redirect(back);
  const list = findList(lists, ctx.entry.builder.default_list ?? "") ?? lists[0];
  const p = await pushCardAction(slug, list.id, clinicId);
  revalidatePath(back);
  redirect(`${back}?push=${p.ok ? "done" : "failed"}`);
}

// One-time catch-up (admin): interviews already under way that have the doctor's own SOP uploaded switch to
// document-first mode. The builder posts a short update note, then its first batch of clarifying questions.
// Each interview gets it once (a message of kind "update"); click again to continue if some are left.
const UPDATE_NOTE =
  "Quick update from VFDA: since you've already uploaded your SOP, I've gone through it and from here on I'll only ask clarifying questions about what it doesn't already cover. Your SOP stays the base of your card.";

export async function sendSopReviewUpdates(): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser();
  if (user?.role !== "vfda_admin") return { ok: false, message: "Not allowed." };
  const db = createAdminClient();
  const { data: rows, error } = await db
    .from("interviews")
    .select("id, clinic_id, builder_id, seq, status, messages, sections_done, sop_name, sop_text, builders!inner(slug, repeatable, kind)")
    .eq("status", "in_progress")
    .not("sop_text", "is", null);
  if (error) return { ok: false, message: error.message };
  type Row = Interview & { builders: { slug: string; repeatable: boolean; kind: string } };
  const todo = ((rows ?? []) as unknown as Row[]).filter(
    (r) => (r.builders.kind === "card" || r.builders.kind === "extra") && (r.sop_text ?? "").trim().length > 50 && !r.messages.some((m) => m.kind === "update"),
  );
  const started = Date.now();
  let updated = 0;
  const failed: string[] = [];
  const access = new Map<string, Awaited<ReturnType<typeof loadClinicAccess>>>();
  const one = async (r: Row) => {
    try {
      if (!access.has(r.clinic_id)) access.set(r.clinic_id, await loadClinicAccess(db, r.clinic_id));
      const loaded = access.get(r.clinic_id);
      if (!loaded) return;
      const entry = resolveEntry(loaded.access, r.builders.repeatable ? sopKey(r.builders.slug, r.seq) : r.builders.slug);
      if (!entry?.version) return;
      const ctx: Ctx = {
        db,
        userId: user.id,
        userName: user.fullName || user.email,
        isAdmin: true,
        clinicId: r.clinic_id,
        clinicName: loaded.clinic.name,
        entry,
        others: loaded.access.filter((a) => a.builder.id !== entry.builder.id),
        all: loaded.access,
        deadDrop: await loadDeadDrop(db, r.clinic_id),
      };
      const sop = withDeadDrop({ name: r.sop_name, text: r.sop_text }, officeDocs(ctx));
      const turn = await interviewTurn({
        builder: entry.builder,
        version: entry.version,
        others: ctx.others.map((o) => ({ name: o.builder.name, scope: o.version?.scope ?? "" })),
        knowledge: await getKnowledge(db, entry.builder.id),
        practice: practiceOf(ctx),
        sopName: sop.name,
        sopText: sop.text,
        sectionsDone: r.sections_done,
        messages: [
          ...r.messages,
          {
            role: "user",
            at: now(),
            text: "[VFDA app note, not from the doctor] This interview now uses document-first mode. Re-read the uploaded SOP and the transcript. Mark every section the SOP or earlier answers already cover as done. Reply with only your first batch of up to 3 numbered clarifying questions about what's still missing or unclear (no greeting, no update note: the app adds one). Don't repeat anything already answered. If nothing essential is missing, say the card is ready and give the three steps.",
          },
        ],
      });
      const next: Message[] = [...r.messages, { role: "assistant", text: `${UPDATE_NOTE}\n\n${turn.reply}`, at: now(), kind: "update" }];
      await save(db, r.id, { messages: next, sections_done: Array.from(new Set([...r.sections_done, ...turn.sections_done])) });
      updated++;
    } catch (e) {
      console.error("sendSopReviewUpdates:", r.id, aiErrorMessage(e));
      failed.push(r.id.slice(0, 8));
    }
  };
  // Three at a time; stop starting new ones near the 5-minute limit (click again for the rest).
  for (let i = 0; i < todo.length && Date.now() - started < 200_000; i += 3) await Promise.all(todo.slice(i, i + 3).map(one));
  const left = todo.length - updated - failed.length;
  return {
    ok: failed.length === 0,
    message: `Updated ${updated} interview${updated === 1 ? "" : "s"} with an uploaded SOP.${left > 0 ? ` ${left} left: click again.` : ""}${failed.length ? ` ${failed.length} failed (try again).` : ""}`,
  };
}


// Dossier C-4: write (or rewrite) the doctor's welcome email to their VA from VFDA's kickoff template, filled with this
// office's details. Saved with the chat (as an "email" entry the chat doesn't show), so it's ready whenever they come back.
export async function kickoffEmailAction(slug: string, clinicId?: string): Promise<ActionResult<KickoffEmail>> {
  const ctx = await authorize(slug, clinicId, true);
  if ("error" in ctx) return fail(ctx.error);
  if (ctx.entry.builder.slug !== KICKOFF_EMAIL_SLUG) return fail("This step doesn't have a welcome email.");
  const interview = ctx.entry.interview;
  if (!interview?.messages.some((m) => m.role === "user")) return fail("Do the debrief first, then come back for your email.");
  try {
    const r = await draftKickoffEmail({ template: KICKOFF_EMAIL_TEMPLATE, messages: interview.messages, practice: practiceOf(ctx), card: interview.card });
    const email: KickoffEmail = { ...r, at: now() };
    const messages: Message[] = [...interview.messages.filter((m) => m.kind !== "email"), { role: "assistant", kind: "email", text: JSON.stringify(email), at: email.at }];
    await save(ctx.db, interview.id, { messages });
    return { ok: true, data: email };
  } catch (e) {
    console.error("kickoffEmail:", aiErrorMessage(e));
    return fail("Writing your email didn't work. Try again in a moment.");
  }
}
