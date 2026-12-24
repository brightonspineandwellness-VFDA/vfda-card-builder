import "server-only";

// Which builders a clinic can open.
//
// Order: builders.unlock_order (active builders only).
// VFDA's override wins: "locked" closes a builder, "open" opens it.
// Otherwise, by the clinic's unlock mode:
//   auto:   the first builder is open; each next one opens when the doctor
//           has pushed the one before it to Trello.
//   manual: nothing opens until VFDA opens it.
// A builder the doctor already started stays open unless VFDA locks it.
//
// Repeatable builders (the Office-Specific SOP Architect) sit outside that chain:
// open in either mode unless VFDA locks them, and each SOP is its own interview,
// addressed by a card key "slug~N" (core cards: just "slug").
//
// Planners (Social Media and Marketing: Flux, Kova) are repeatable too (one plan per run),
// but stay locked in either mode until VFDA opens them for the clinic.
//
// Safehouse debriefs (Mission 02) open one step at a time: Mission 01 done and every step before it
// verified (src/lib/steps.ts). VFDA's override still wins.

import type { Builder, BuilderVersion, Clinic, Db, Interview } from "@/lib/builders";
import { getClinic, getInterviews, getOverrides, getVersions, isCore, isExtra, isHandbook, isPlanner, isSafehouse, listBuilders } from "@/lib/builders";
import { demoOpKey } from "@/lib/test-mode";
import { DEMO_M1, OPEN_M2, getClinicSteps, sealedKey, STAGE2, stage2GroupOf, stage2Open, stage2Step, STAGE2_STEPS } from "@/lib/steps";
import { canPushToTrello } from "@/lib/trello";

export type CardStatus = "pushed" | "in_progress" | "open" | "locked";

export type BuilderAccess = {
  builder: Builder;
  version: BuilderVersion | null;
  interview: Interview | null;
  override: "locked" | "open" | null;
  status: CardStatus;
  // For a locked card: what it's waiting on.
  waitingOn: string | null;
  // Repeatable builders: every SOP this clinic has (interview is then the one SOP in view, or null).
  sops: Interview[];
  // The card key used in URLs and actions: "slug" or, for one SOP, "slug~N".
  key: string;
};

export const sopKey = (slug: string, seq: number) => `${slug}~${seq}`;
export function parseKey(key: string): { slug: string; seq: number | null } | null {
  const m = key.match(/^([a-z0-9][a-z0-9-]{0,62})(?:~([1-9][0-9]{0,4}))?$/);
  return m ? { slug: m[1], seq: m[2] ? Number(m[2]) : null } : null;
}

// One card's entry by key: a core card, or one SOP of a repeatable builder.
export function resolveEntry(access: BuilderAccess[], key: string): BuilderAccess | null {
  const k = parseKey(decodeURIComponent(key));
  if (!k) return null;
  const entry = access.find((a) => a.builder.slug === k.slug);
  if (!entry) return null;
  if (!entry.builder.repeatable) return k.seq === null ? entry : null;
  if (k.seq === null) return null;
  const interview = entry.sops.find((i) => i.seq === k.seq) ?? null;
  if (!interview) return null;
  const started = interview.status === "pushed" || interview.messages.some((m) => m.role === "user");
  const status: CardStatus = entry.status === "locked" ? "locked" : interview.status === "pushed" ? "pushed" : started ? "in_progress" : "open";
  return { ...entry, interview, status, key: sopKey(k.slug, k.seq) };
}

// A SOP's (or plan's) name for lists: its card title once built.
export const sopTitle = (i: Interview, noun = "SOP") => i.card?.title?.trim() || `${noun} ${i.seq} (in progress)`;
export const runNoun = (b: Pick<Builder, "kind">) => (isPlanner(b) ? "Plan" : "SOP");

export function computeAccess(
  clinic: Pick<Clinic, "unlock_mode">,
  builders: Builder[],
  versions: Map<string, BuilderVersion>,
  interviews: Interview[],
  overrides: Map<string, "locked" | "open">,
  safehouseOpen: (slug: string) => { open: boolean; waitingOn: string } = () => ({ open: false, waitingOn: "Opens with Mission 02" }),
): BuilderAccess[] {
  const repeatable = new Set(builders.filter((b) => b.repeatable).map((b) => b.id));
  const byBuilder = new Map(interviews.filter((i) => !repeatable.has(i.builder_id) && i.seq === 1).map((i) => [i.builder_id, i]));
  const chain = builders.filter((b) => isCore(b));
  return builders.map((builder) => {
    const override = overrides.get(builder.id) ?? null;
    const version = versions.get(builder.current_version_id ?? "") ?? null;
    if (builder.repeatable) {
      const open = isPlanner(builder) ? override === "open" : override !== "locked";
      return {
        builder,
        version,
        interview: null,
        override,
        status: open ? "open" : "locked",
        waitingOn: open ? null : isPlanner(builder) ? "VFDA unlocks this bonus planner for your office" : "VFDA will unlock this for you",
        sops: interviews.filter((i) => i.builder_id === builder.id),
        key: builder.slug,
      };
    }
    const interview = byBuilder.get(builder.id) ?? null;
    if (isSafehouse(builder)) {
      const gate = safehouseOpen(builder.slug);
      const open = override === "locked" ? false : override === "open" ? true : gate.open;
      const started = !!interview && (interview.status === "pushed" || interview.messages.some((m) => m.role === "user"));
      const status: CardStatus = !open ? "locked" : interview?.status === "pushed" ? "pushed" : started ? "in_progress" : "open";
      return { builder, version, interview, override, status, waitingOn: open ? null : override === "locked" ? "VFDA will unlock this for you" : gate.waitingOn, sops: [], key: builder.slug };
    }
    if (isHandbook(builder) || isExtra(builder)) {
      // Standing Orders and optional operations (8. Ledger): one per office, open any time unless VFDA locks it.
      const open = override !== "locked";
      const started = !!interview && (interview.status === "pushed" || interview.messages.some((m) => m.role === "user"));
      const status: CardStatus = !open ? "locked" : interview?.status === "pushed" ? "pushed" : started ? "in_progress" : "open";
      return { builder, version, interview, override, status, waitingOn: open ? null : "VFDA will unlock this for you", sops: [], key: builder.slug };
    }
    const n = chain.indexOf(builder);
    const prev = n > 0 ? chain[n - 1] : null;
    const prevPushed = !prev || byBuilder.get(prev.id)?.status === "pushed";
    const started = !!interview && (interview.status === "pushed" || interview.messages.some((m) => m.role === "user"));

    let open: boolean;
    if (override === "locked") open = false;
    else if (override === "open") open = true;
    else if (started) open = true;
    else open = clinic.unlock_mode === "auto" ? prevPushed : false;

    const status: CardStatus = !open ? "locked" : interview?.status === "pushed" ? "pushed" : started ? "in_progress" : "open";
    const waitingOn =
      status !== "locked"
        ? null
        : override === "locked" || clinic.unlock_mode === "manual" || !prev
          ? "VFDA will unlock this card for you"
          : `Unlocks when you finish ${prev.name}`;
    return { builder, version, interview, override, status, waitingOn, sops: [], key: builder.slug };
  });
}

// The next core card after this one (for "Unlocked: ..." messages).
export const nextCore = (access: BuilderAccess[], builderId: string) => {
  const chain = access.filter((a) => isCore(a.builder));
  const n = chain.findIndex((a) => a.builder.id === builderId);
  return n >= 0 ? (chain[n + 1] ?? null) : null;
};

// Mission 01 is done when every core card is finished, on the linked Trello board (when it can be pushed) and its
// field manual downloaded (sealed). Same rule as the dashboard and the step ticks.
export function stage1DoneOf(clinic: Pick<Clinic, "trello_board_id">, access: BuilderAccess[], done: Set<string>): boolean {
  if (done.has(DEMO_M1) || done.has(OPEN_M2)) return true;
  const core = access.filter((a) => isCore(a.builder));
  const onTrello = (a: BuilderAccess) => !clinic.trello_board_id || !canPushToTrello(a.builder) || !!a.interview?.trello_card_url;
  return core.length > 0 && core.every((a) => done.has(demoOpKey(a.builder.slug)) || (a.status === "pushed" && done.has(sealedKey(a.builder.slug)) && onTrello(a)));
}

export async function loadClinicAccess(db: Db, clinicId: string) {
  const clinic = await getClinic(db, clinicId);
  if (!clinic) return null;
  const [builders, interviews, overrides, done] = await Promise.all([
    listBuilders(db, { activeOnly: true }),
    getInterviews(db, clinicId),
    getOverrides(db, clinicId),
    getClinicSteps(db, clinicId),
  ]);
  const versions = await getVersions(db, builders.map((b) => b.id));
  // Core cards don't depend on safehouse access, so Mission 01 is worked out first, then the safehouse gates.
  const base = computeAccess(clinic, builders, versions, interviews, overrides);
  if (!builders.some(isSafehouse)) return { clinic, access: base };
  const s1 = stage1DoneOf(clinic, base, done);
  const gate = (slug: string) => {
    const step = stage2Step(slug);
    if (!step) return { open: false, waitingOn: "Not part of Mission 02" };
    if (!s1) return { open: false, waitingOn: "Opens when Mission 01 is complete" };
    if (stage2Open(slug, s1, done)) return { open: true, waitingOn: "" };
    const group = stage2GroupOf(slug);
    const gi = group ? STAGE2.indexOf(group) : -1;
    // The first earlier dossier that isn't done (a pending live install only counts as done for the very next one).
    const blocking = STAGE2.slice(0, Math.max(gi, 0)).find((pg, pi) => !pg.steps.every((s) => done.has(s.key) || (pi === gi - 1 && s.mode === "coach")));
    if (blocking) {
      const install = blocking.steps.find((s) => s.mode === "coach" && !done.has(s.key));
      const rest = blocking.steps.some((s) => s.mode !== "coach" && !done.has(s.key));
      return { open: false, waitingOn: install && !rest ? `Opens when your ${install.real ?? install.name} is done with VFDA` : `Opens when Dossier ${blocking.code} (${blocking.name}) is done` };
    }
    const before = STAGE2_STEPS[STAGE2_STEPS.indexOf(step) - 1];
    return { open: false, waitingOn: `Opens when "${before?.name ?? "the step before"}" is done` };
  };
  return { clinic, access: computeAccess(clinic, builders, versions, interviews, overrides, gate) };
}

export const STATUS_LABEL: Record<CardStatus, string> = {
  pushed: "Pushed to Trello",
  in_progress: "In progress",
  open: "Ready to start",
  locked: "Locked",
};

// "Done" for a card finished as a PDF, "Pushed to Trello" once it's on the board.
export const statusLabel = (a: Pick<BuilderAccess, "status" | "interview">) =>
  a.status === "pushed" && !a.interview?.trello_card_url ? "Done" : STATUS_LABEL[a.status];
