// The doctor's dashboard, "covert ops" look (Dr. Matt's design canvas, Covert version).
//   Mission 01: the 7 core cards (operations); Special equipment: The Lab (custom SOPs)
//   Mission 02: the safehouse, one step at a time (debrief → setup PDF → proof → VFDA verifies; opens when Mission 01 is done)
//   Mission 03: hire & onboard checklist      (doctor ticks; opens when Mission 02 is done)
//   Monthly ops: the bonus planners (Flux, Kova, Beacon, Axel), released by VFDA per clinic.

import { JetBrains_Mono, Oswald } from "next/font/google";
import type { CSSProperties, ReactNode } from "react";
import { sopKey, sopTitle, type BuilderAccess } from "@/lib/access";
import { startSopAction } from "@/lib/interview-actions";
import { toggleStepAction } from "@/lib/step-actions";
import { DeadDrop } from "@/components/builder/dead-drop";
import { SealDownload } from "@/components/builder/seal-download";
import { ReadTick } from "@/components/builder/read-tick";
import { StepRow } from "@/components/builder/step-row";
import type { QuizVa } from "@/lib/quiz-app";
import { demoOpKey } from "@/lib/test-mode";
import { DEMO_M1, OPEN_M2, HIRE, hiredAndWelcomed, WELCOME_SENT, QUIZ_WEEKS, QUIZZES_PER_WEEK, READINESS_KEY, SHADOW, SHADOW_KEYS, sealedKey, STAGE2, STAGE2_KEYS, stage2Open, weekDone as weekDoneOf, type Step } from "@/lib/steps";

const oswald = Oswald({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-oswald" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-mono-ops" });

const RED = "#ef4444";
const GRN = "#4ade80";
const DIM = "#8b95a5";
const LINE = "#1f2630";
const PANEL = "#0e1217";

const OSW: CSSProperties = { fontFamily: "var(--font-oswald), sans-serif", textTransform: "uppercase" };
const MONO: CSSProperties = { fontFamily: "var(--font-mono-ops), monospace" };

// The operations, by the core cards' order.
// Optional operations shown after Endgame, by builder slug. Open any time; not needed for Mission 02.
const EXTRA_OPS: Record<string, { name: string; phase: string; objective: string }> = {
  ledger: { name: "Ledger", phase: "OPTIONAL", objective: "Every charge posted, every claim sent, every balance known." },
};

const OPS: { name: string; phase: string; objective: string }[] = [
  { name: "Fluent", phase: "KNOW", objective: "Your philosophy, in their words, before the first call." },
  { name: "Protocol", phase: "KNOW", objective: "Briefed on your standards. Accountable to your mission." },
  { name: "Recon", phase: "KNOW", objective: "The 30,000-ft view: every stage of care, and who owns it." },
  { name: "Phantom", phase: "RUN", objective: "Opened and closed virtually. Ready before you arrive, buttoned up after you leave." },
  { name: "Rendezvous", phase: "RUN", objective: "Patients stay on track. The schedule stays full. By your rules." },
  { name: "Checkpoint", phase: "KEEP", objective: "Progress checked. Plan renewed. No patient slips through." },
  { name: "Endgame", phase: "KEEP", objective: "The full operation, first call to fully on board." },
];

// The planners' names on the dashboard (Dr. Matt's canvas). Their builder names stay as they are.
const BONUS: Record<string, { name: string; role: string; power: string }> = {
  flux: { name: "Ground Game", role: "SOCIAL", power: "Your social presence, managed every month. No ad budget required." },
  kova: { name: "Inner Circle", role: "INTERNAL", power: "Turns the patients you have into the referrals you want." },
  beacon: { name: "Beacon", role: "GOOGLE", power: "Keeps your office on the map when patients go looking." },
  axel: { name: "Alliance", role: "OUTREACH", power: "Recruits allies in your community, one meeting at a time." },
};

// "Core Info: Basics of Chiropractic" -> "Basics of Chiropractic"
const shortName = (name: string) => name.replace(/^(core info|how to)\s*:\s*/i, "");
const opOf = (a: BuilderAccess, i: number) => OPS[i] ?? { name: shortName(a.builder.name), phase: "", objective: a.version?.blurb ?? "" };

function Stamp({ color, children, rotate = -5, size = 13, bg }: { color: string; children: ReactNode; rotate?: number; size?: number; bg?: string }) {
  return (
    <span
      style={{ ...MONO, fontWeight: 600, fontSize: size, letterSpacing: "0.14em", color, border: `2px solid ${color}`, padding: "3px 8px", transform: `rotate(${rotate}deg)`, whiteSpace: "nowrap", background: bg, display: "inline-block" }}
    >
      {children}
    </span>
  );
}

function SectionHead({ kicker, title, note, sub, plainNote }: { kicker: string; title: string; note: string; sub?: string; plainNote?: boolean }) {
  return (
    <div className="mt-20 mb-6 flex flex-wrap items-end justify-between gap-3 border-t pt-7" style={{ borderColor: LINE }}>
      <div>
        <div style={{ ...MONO, fontSize: 13, letterSpacing: "0.16em", color: "#f87171" }}>{kicker}</div>
        <h2 className="mt-2.5" style={{ ...OSW, fontWeight: 700, fontSize: 44, lineHeight: 1.05, color: "#e6e9ee" }}>
          {title}
        </h2>
        {sub && <p style={{ margin: "8px 0 0", fontSize: 16, color: "#aab3c2" }}>{sub}</p>}
      </div>
      <div style={plainNote ? { fontSize: 15, color: DIM } : { ...MONO, fontSize: 13, color: DIM }}>{note}</div>
    </div>
  );
}


// One week's quizzes (from the quiz app), as they're done: retaken, and the doctor report PDF (no scores).
// One week of field training: collapsible report lists (quiz reports; week 2 also call practice reports).
function Drop({ title, count, children }: { title: string; count: string; children: ReactNode }) {
  return (
    <details className="group mt-2 rounded" style={{ border: `1px solid ${LINE}`, background: "#0b0e12" }}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden" style={{ ...MONO, fontSize: 12, letterSpacing: "0.12em", color: "#c3cad6" }}>
        <span>
          <span aria-hidden="true" className="mr-2 inline-block w-3 group-open:hidden" style={{ color: "#f87171" }}>
            ▸
          </span>
          <span aria-hidden="true" className="mr-2 hidden w-3 group-open:inline-block" style={{ color: "#f87171" }}>
            ▾
          </span>
          {title}
        </span>
        <span style={{ color: DIM }}>{count}</span>
      </summary>
      <div className="flex flex-col gap-1.5 px-3 pb-3">{children}</div>
    </details>
  );
}

const pdfLink = { ...MONO, fontSize: 12, fontWeight: 600, color: "#f87171" } as const;
const rowBox = { background: "#141a21", border: `1px solid ${LINE}` } as const;

function WeekReports({ vas, week, base }: { vas: QuizVa[]; week: number; base: string }) {
  const many = vas.length > 1;
  const quizRows = vas.flatMap((v) => v.quizzes.filter((q) => q.week === week).sort((a, b) => a.day - b.day).map((q) => ({ v, q })));
  const callRows = week === 2 ? vas.flatMap((v) => (v.calls ?? []).map((c) => ({ v, c }))) : [];
  return (
    <>
      <Drop title="QUIZ REPORTS" count={`${quizRows.length}/${QUIZZES_PER_WEEK * Math.max(vas.length, 1)}`}>
        {quizRows.length ? (
          quizRows.map(({ v, q }) => (
            <div key={`${v.name}-${q.day}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded px-3 py-2" style={rowBox}>
              <span className="min-w-0 flex-1" style={{ fontSize: 14, color: "#c3cad6" }}>
                Quiz {(week - 1) * QUIZZES_PER_WEEK + q.day}
                {many ? ` · ${v.name}` : ""}
              </span>
              {q.retaken && (
                <span style={{ ...MONO, fontSize: 10, letterSpacing: "0.12em", color: "#fbbf24", border: "1px solid #fbbf24", padding: "1px 6px" }}>RETAKEN</span>
              )}
              {q.report_pdf ? (
                <a href={q.report_pdf.startsWith("demo:") ? `${base}/quiz-pdf?kind=demo-quiz&n=${q.report_pdf.slice(5)}` : q.report_pdf} target="_blank" rel="noopener noreferrer" className="hover:underline" style={pdfLink}>
                  REPORT PDF ↗
                </a>
              ) : (
                <span style={{ ...MONO, fontSize: 11, color: DIM }}>REPORT PENDING</span>
              )}
            </div>
          ))
        ) : (
          <div style={{ fontSize: 14, color: DIM }}>Quiz reports appear here as your VA takes them.</div>
        )}
      </Drop>
      {week === 2 && (
        <Drop title="CALL PRACTICE REPORTS" count={String(callRows.length)}>
          {callRows.length ? (
            callRows.map(({ v, c }) => (
              <div key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded px-3 py-2" style={rowBox}>
                <span className="min-w-0 flex-1" style={{ fontSize: 14, color: "#c3cad6" }}>
                  Report {c.sequence} · calls {c.first}–{c.last}
                  {many ? ` · ${v.name}` : ""}
                </span>
                <a href={`${base}/quiz-pdf?kind=call&id=${c.id}`} target="_blank" rel="noopener noreferrer" className="hover:underline" style={pdfLink}>
                  REPORT PDF ↗
                </a>
              </div>
            ))
          ) : (
            <div style={{ fontSize: 14, color: DIM }}>A report appears here after every 10 practice calls.</div>
          )}
        </Drop>
      )}
    </>
  );
}

// One Mission 02 step. "read" steps are ticked (StepRow); the others go debrief → setup PDF → self-check
// ("coach" A-3: VFDA marks it done after the live install).
function SafehouseRow({
  step,
  entry,
  done,
  next,
  open,
  base,
  bookUrl,
}: {
  step: Step;
  entry?: BuilderAccess;
  done: boolean;
  next: boolean;
  open: boolean;
  base: string;
  bookUrl?: string; // A-3: where the office books its live install with VFDA
}) {
  const built = !!entry?.interview?.card;
  const started = entry?.status === "in_progress";
  const coach = step.mode === "coach";
  const debriefHref = entry ? `${base}/b/${entry.builder.slug}` : undefined;
  // Chips on the right. Once the debrief is built, its chat and setup PDF stay one click away, next to the self-check.
  type Chip = { label: string; color: string; href?: string; solid?: boolean; external?: boolean; pulse?: boolean };
  const chips: Chip[] = done
    ? [...(built && debriefHref ? [{ label: "DEBRIEF", color: DIM, href: debriefHref }] : []), { label: "DONE", color: GRN }]
    : !open
      ? []
      : !built
        ? [{ label: started ? "CONTINUE DEBRIEF" : "START DEBRIEF", color: RED, href: debriefHref, solid: true, pulse: next }]
        : [
            { label: "DEBRIEF", color: "#c3cad6", href: debriefHref },
            coach
              ? { label: bookUrl ? "BOOK LIVE INSTALL ↗" : "LIVE INSTALL WITH VFDA", color: "#fbbf24", href: bookUrl, external: true }
              : { label: "TICK YOUR CHECKLIST →", color: RED, href: `${base}/proof/${step.key}`, solid: true, pulse: true },
          ];
  const nameColor = done ? "#aab3c2" : next ? "#ffffff" : open ? "#c3cad6" : DIM;
  const chip = (c: Chip) => {
    const style = {
      ...MONO,
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: "0.1em",
      color: c.solid ? "#12060a" : c.color,
      background: c.solid ? c.color : "transparent",
      border: `1px solid ${c.color}`,
      padding: "3px 7px",
      whiteSpace: "nowrap" as const,
    };
    return c.href ? (
      <a key={c.label} href={c.href} {...(c.external ? { target: "_blank", rel: "noreferrer" } : {})} className={`shrink-0 no-underline hover:opacity-85${c.pulse ? " pulse-cta" : ""}`} style={style}>
        {c.label}
      </a>
    ) : (
      <span key={c.label} className="shrink-0" style={style}>
        {c.label}
      </span>
    );
  };
  return (
    <div className="flex min-h-[34px] w-full flex-wrap items-center gap-x-3 gap-y-1.5">
      <span
        aria-hidden="true"
        className="flex h-[18px] w-[18px] shrink-0"
        style={{ background: done ? GRN : "transparent", border: `2px solid ${done ? GRN : next ? RED : "#3a4250"}`, boxSizing: "border-box" }}
      />
      {/* A minimum width, so the chips wrap below a long name instead of squeezing it into one word per line. */}
      <span className="min-w-[10rem] flex-1" title={step.real} style={{ fontSize: 15, color: nameColor, fontWeight: next && !done ? 600 : 400 }}>
        {step.name}
      </span>
      <span className="flex flex-wrap gap-1.5">{chips.map(chip)}</span>
      {!built && !done && open && next && step.brief?.length ? (
        <span className="w-full pl-[30px]" style={{ fontSize: 13.5, lineHeight: 1.45, color: "#c3cad6" }}>
          {step.brief.join(" ")}
        </span>
      ) : null}
      {!coach && built && !done && open && (
        <span className="w-full pl-[30px]" style={{ fontSize: 13.5, lineHeight: 1.45, color: "#fbbf24" }}>
          Your setup PDF is ready. Do the setup, then tick your checklist. Ticking it clears this step.
        </span>
      )}
      {coach && built && !done && open && (
        <span className="w-full pl-[30px]" style={{ ...MONO, fontSize: 10.5, letterSpacing: "0.08em", color: DIM }}>
          KEEP GOING WITH THE NEXT STEPS. VFDA TICKS THIS ONE AFTER YOUR INSTALL SESSION.
        </span>
      )}
    </div>
  );
}

export function CovertDashboard({
  clinicName,
  access,
  steps,
  base,
  clinicId,
  quizzes = [],
  deadDrop = [],
  needsCheck = new Set<string>(),
  needsPush = new Set<string>(),
  boardUrl,
  readCards = {},
  readinessUrl,
}: {
  boardUrl?: string; // the clinic's Trello board (Dossier C's read steps point to their cards there)
  readCards?: Record<string, string>; // Dossier C read steps: the link to that step's own card on the board, when found
  readinessUrl?: string; // where the doctor books the readiness check (READINESS_BOOKING_URL)
  needsPush?: Set<string>; // finished operations not yet on the office's linked Trello board: push first, then the field manual
  needsCheck?: Set<string>; // finished operations whose latest card hasn't passed the check (PDF would be a draft)
  clinicName: string;
  access: BuilderAccess[]; // core cards, repeatable builders and planners
  steps: Set<string>;
  base: string;
  clinicId?: string; // set when VFDA views as the doctor
  quizzes?: QuizVa[]; // the VA's quiz results from the quiz app
  deadDrop?: { id: string; name: string; created_at: string }[]; // the clinic's Dead Drop files
}) {
  const core = access.filter((a) => !a.builder.repeatable && a.builder.kind === "card");
  const handbook = access.find((a) => a.builder.kind === "handbook");
  const extras = access.filter((a) => a.builder.kind === "extra"); // optional operations after Endgame (8. Ledger)
  // The Lab (custom SOP builder) is hidden from the dashboard for now: VFDA is keeping it for the monthly missions.
  // Its pages still work, and VFDA can still open it per clinic. Set SHOW_LAB to true to bring the card back.
  const SHOW_LAB = false;
  const labs = SHOW_LAB ? access.filter((a) => a.builder.repeatable && a.builder.kind !== "planner") : [];
  const planners = access.filter((a) => a.builder.kind === "planner");
  const safehouse = new Map(access.filter((a) => a.builder.kind === "safehouse").map((a) => [a.builder.slug, a])); // Mission 02 debriefs

  // An operation is cleared when it's finished, on the office's Trello board (if one is linked) and its field
  // manual is downloaded (sealed). Mission 02 opens when all 7 are cleared.
  const cleared = (a: BuilderAccess) =>
    steps.has(DEMO_M1) ||
    steps.has(demoOpKey(a.builder.slug)) ||
    (a.status === "pushed" && steps.has(sealedKey(a.builder.slug)) && !needsPush.has(a.builder.slug) && !needsCheck.has(a.builder.slug));
  const s1 = core.filter(cleared).length;
  const s1Done = core.length > 0 && s1 === core.length;
  // Mission 02 can also be opened by VFDA while Mission 01 is still in progress (OPEN_M2).
  const s1Gate = s1Done || steps.has(OPEN_M2);
  const s2 = STAGE2_KEYS.filter((k) => steps.has(k)).length;
  const s2Steps = s2 === STAGE2_KEYS.length;
  // Mission 03 opens after the 12 steps AND the 15-minute readiness check with VFDA.
  const ready = steps.has(READINESS_KEY);
  const s2Done = s2Steps && ready;
  const hired = hiredAndWelcomed(steps); // hired AND welcome email sent with logins
  // A training week is cleared when a VA has taken all its quizzes.
  const weekDone = (week: number) => weekDoneOf(quizzes, week);
  const ob = QUIZ_WEEKS.filter((w) => weekDone(w.week)).length;
  const s3 = (hired ? 1 : 0) + ob;
  // Shadow (Monthly ops): Viktor's 30-day Show Me path, opens when field training is done.
  const shadowOpen = ob === QUIZ_WEEKS.length;
  const shadowPassed = SHADOW_KEYS.filter((k) => steps.has(k)).length;
  const shadowDone = shadowPassed === SHADOW_KEYS.length;
  const s3Total = 1 + QUIZ_WEEKS.length;
  const s3Done = s3 === s3Total;

  // Overall progress: the system (Missions 01 and 02, ending with the final interview) is 80%; hiring and onboarding
  // (the hire, then the VA's tests and final training) take it to 95%; the 30-day Shadow is the last 5%.
  const sysTotal = core.length + STAGE2_KEYS.length + 1;
  const sys = s1 + s2 + (ready ? 1 : 0);
  const sysDone = s1Done && s2Done; // "100% built" only when all 7 operations are really cleared, even if VFDA opened Mission 02 early
  const pct = Math.min(
    100,
    Math.floor((sysTotal ? (sys / sysTotal) * 80 : 0) + (s3Total ? (s3 / s3Total) * 15 : 0) + (SHADOW_KEYS.length ? (shadowPassed / SHADOW_KEYS.length) * 5 : 0)),
  );
  const filled = Math.floor(pct / 5); // the bar: 20 blocks of 5% (16 system, 3 hire & onboard, 1 Shadow)
  const stageNum = !s1Gate ? 1 : !s2Done ? 2 : !s3Done ? 3 : 0;

  const nextCore = core.findIndex((a) => !cleared(a));
  // A-3 (live install with VFDA) waits on VFDA's tick, so it doesn't stay the "next" step once its debrief is built.
  // Dossiers open one after another: A when Mission 01 is complete, then each when the one before it is.
  // A pending live install only lets the very next dossier open (B); C needs it done.
  const dossierOpen = (gi: number) =>
    s1Gate && STAGE2.slice(0, gi).every((d, di) => d.steps.every((s) => steps.has(s.key) || (di === gi - 1 && s.mode === "coach")));
  // What a locked dossier is waiting on: the live install with VFDA, or the dossier before it.
  const lockedUntil = (gi: number) => {
    if (gi === 0) return "LOCKED UNTIL MISSION 01 IS COMPLETE";
    const coachPending = STAGE2.slice(0, gi).some((d) => d.steps.some((s) => s.mode === "coach" && !steps.has(s.key)));
    const othersDone = STAGE2.slice(0, gi).every((d) => d.steps.every((s) => s.mode === "coach" || steps.has(s.key)));
    if (coachPending && othersDone) return "OPENS AFTER YOUR LIVE INSTALL WITH VFDA";
    return `LOCKED UNTIL ${STAGE2[gi - 1].name.toUpperCase()}`;
  };
  const coachWaiting = STAGE2.flatMap((g) => g.steps).find((s) => s.mode === "coach" && !steps.has(s.key) && safehouse.get(s.key)?.interview?.card);
  const nextS2 =
    STAGE2.flatMap((g, gi) => (dossierOpen(gi) ? g.steps : [])).find((s) => !steps.has(s.key) && !(s.mode === "coach" && safehouse.get(s.key)?.interview?.card)) ??
    (coachWaiting ? { ...coachWaiting, name: `Your live install with VFDA (${coachWaiting.name})` } : undefined);
  const nextS3 = !steps.has(HIRE.key) ? HIRE : !steps.has(WELCOME_SENT.key) ? WELCOME_SENT : { key: "", name: `${QUIZ_WEEKS.find((w) => !weekDone(w.week))?.label ?? "Field training"} quizzes` };
  // Finished and pushed but its field manual not downloaded yet: the next objective is that download, not the debrief.
  const nextNeedsPdf = stageNum === 1 && core[nextCore]?.status === "pushed" && !needsPush.has(core[nextCore].builder.slug) && !needsCheck.has(core[nextCore].builder.slug);
  const nextName =
    stageNum === 1
      ? nextNeedsPdf
        ? `Download the Operation ${nextCore + 1} field manual`
        : `Operation ${nextCore + 1}. ${opOf(core[nextCore], nextCore).name}`
      : stageNum === 2
        ? (nextS2?.name ?? "Final interview with Dr. Matt")
        : stageNum === 3
          ? (nextS3?.name ?? "")
          : shadowDone
            ? "Mission complete"
            : "30-day Shadow";
  const nextHref = stageNum === 1 && core[nextCore]?.status !== "locked" ? `${base}/b/${core[nextCore].builder.slug}${nextNeedsPdf ? "/card/pdf" : ""}` : null;

  const tick = (key: string) => toggleStepAction.bind(null, key, clinicId, base);
  const mission = (n: number, name: string, done: number, of: number) => {
    const cur = stageNum === n;
    return { n, name, done, of, pct: of ? Math.round((done / of) * 100) : 0, stamp: done === of && of > 0 ? "CLEARED" : cur ? "IN PROGRESS" : "SEALED", color: done === of && of > 0 ? GRN : cur ? RED : DIM, cur };
  };
  const missions = [mission(1, "Build the framework", s1, core.length), mission(2, "Build the safehouse", s2 + (ready ? 1 : 0), STAGE2_KEYS.length + 1), mission(3, "Recruit your asset", s3, s3Total)];

  return (
    <div
      className={`${oswald.variable} ${mono.variable} pb-20`}
      style={{ background: "#07090c", color: "#e6e9ee", fontFamily: "var(--font-inter), Inter, system-ui, sans-serif" }}
    >
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b py-5" style={{ borderColor: LINE, ...MONO, fontSize: 13, letterSpacing: "0.08em" }}>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: RED, boxShadow: `0 0 12px ${RED}` }} />
          <span style={{ fontWeight: 600 }}>VFDA {"//"} COVERT OPERATIONS</span>
        </div>
        <div style={{ color: DIM }}>
          AGENT FILE: {clinicName.toUpperCase()} · {stageNum ? `MISSION 0${stageNum}` : "ALL MISSIONS COMPLETE"}
        </div>
      </div>

      {/* Briefing + mission status */}
      <div className="flex flex-wrap items-stretch justify-between gap-10 pt-14 pb-10">
        <div className="min-w-0 flex-[1_1_520px]">
          <div style={{ ...MONO, fontSize: 13, letterSpacing: "0.16em", color: "#f87171" }}>BRIEFING 001 · EYES ONLY</div>
          <h1 className="mt-4 text-[2.6rem] sm:text-[5rem]" style={{ ...OSW, fontWeight: 700, lineHeight: 0.95, letterSpacing: "0.01em", color: "#e6e9ee" }}>
            Operation:
            <br />
            Virtual
            <br />
            Front Desk.
          </h1>
          <p className="mt-6 max-w-[560px]" style={{ fontSize: 18, lineHeight: 1.55, color: "#aab3c2" }}>
            Build the framework. Secure the safehouse. Recruit your field-trained human asset. Each mission unlocks the next.
          </p>
          <p className="mt-3.5 max-w-[560px]" style={{ fontSize: 16, lineHeight: 1.55, color: DIM }}>
            In plain English: we build your playbook, set up your systems, then hire and train your virtual front desk.
          </p>
          <div className="mt-7 flex flex-wrap gap-2.5" style={{ ...MONO, fontSize: 13, letterSpacing: "0.1em" }}>
            <div className="border px-3 py-2" style={{ borderColor: "#2a313c" }}>
              <span style={{ color: DIM }}>START TO LIVE:</span> 90–120 DAYS
            </div>
            <div className="border px-3 py-2" style={{ borderColor: "#2a313c" }}>
              <span style={{ color: DIM }}>EACH DEBRIEF:</span> ~30 MIN OF YOUR TIME
            </div>
          </div>
          <p className="mt-5 max-w-[560px]" style={{ fontSize: 18, lineHeight: 1.5, color: "#e6e9ee" }}>
            <span style={{ ...MONO, fontSize: 14, letterSpacing: "0.14em", color: GRN }}>END STATE · </span>
            You focus on patients. Your front desk runs itself, and reports to you.
          </p>
        </div>
        <div className="flex flex-[0_1_420px] flex-col gap-4 rounded-md border p-7" style={{ background: PANEL, borderColor: LINE }}>
          <div className="flex justify-between" style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: DIM }}>
            <span>MISSION STATUS</span>
            <span>{sysDone ? "SYSTEM 100% BUILT" : `SYSTEM ${sys}/${sysTotal}`}</span>
          </div>
          <div style={{ ...OSW, fontWeight: 700, fontSize: 96, lineHeight: 1 }}>
            {pct}
            <span style={{ fontSize: 48, color: DIM }}>%</span>
          </div>
          <div aria-hidden="true" className="grid gap-[3px]" style={{ gridTemplateColumns: "repeat(20, minmax(0, 1fr))" }}>
            {Array.from({ length: 20 }, (_, i) => (
              <div key={i} style={{ height: 18, background: i < filled ? (i < 16 ? RED : GRN) : i < 16 ? LINE : "#1a2a20" }} />
            ))}
          </div>
          <div className="flex justify-between" style={{ ...MONO, fontSize: 10.5, letterSpacing: "0.1em", color: DIM }}>
            <span>SYSTEM · 80%</span>
            <span>HIRE &amp; ONBOARD · 15% · SHADOW · 5%</span>
          </div>
          <div style={{ ...MONO, fontSize: 13, letterSpacing: "0.1em", color: "#f87171" }}>
            {stageNum ? `MISSION 0${stageNum} OF 03 · IN PROGRESS` : shadowDone ? "ALL MISSIONS COMPLETE" : "30-DAY SHADOW · IN PROGRESS"}
          </div>
          {sysDone && (
            <div style={{ fontSize: 14, lineHeight: 1.45, color: "#aab3c2" }}>
              Your system is 100% built. The last 20% is your asset: hire, field training and the final training, then the 30-day Shadow.
            </div>
          )}
          <div>
            <div style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: DIM }}>NEXT OBJECTIVE</div>
            {nextHref ? (
              <a href={nextHref} className="mt-1.5 block hover:underline" style={{ ...OSW, fontWeight: 500, fontSize: 26, color: "#e6e9ee" }}>
                {nextName} →
              </a>
            ) : (
              <div className="mt-1.5" style={{ ...OSW, fontWeight: 500, fontSize: 26 }}>
                {nextName}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* The three missions */}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
        {missions.map((m) => (
          <div key={m.n} className="flex flex-col gap-2.5 overflow-hidden rounded-md border px-6 py-5" style={{ background: PANEL, borderColor: m.cur ? RED : LINE }}>
            <div style={{ ...MONO, fontSize: 12, letterSpacing: "0.16em", color: DIM }}>MISSION 0{m.n}</div>
            <div style={{ ...OSW, fontWeight: 700, fontSize: 28 }}>{m.name}</div>
            <div className="flex items-center justify-between gap-3">
              <div className="h-1.5 flex-1" style={{ background: LINE }}>
                <div className="h-1.5" style={{ width: `${m.pct}%`, background: m.done === m.of ? GRN : RED }} />
              </div>
              <Stamp color={m.color} rotate={-4} size={12}>
                {m.stamp}
              </Stamp>
            </div>
            {m.done === m.of && m.of > 0 && (
              <a href={`${base}/share/${m.n}`} className="self-start hover:underline" style={{ ...MONO, fontSize: 12, fontWeight: 600, color: "#f87171" }}>
                DOWNLOAD SHARE CARD ↓
              </a>
            )}
          </div>
        ))}
      </div>

      <DeadDrop files={deadDrop} clinicId={clinicId} base={base} />

      {/* Mission 01: the core cards */}
      <div id="mission-01" />
      <SectionHead kicker="MISSION 01 · BUILD THE FRAMEWORK" title={`${core.length === 7 ? "Seven" : core.length} operations`} note="Each one is a short debrief. It checks your Dead Drop first, then asks only what is missing." plainNote />
      <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(270px,1fr))]">
        {core.map((a, i) => {
          const op = opOf(a, i);
          const locked = a.status === "locked";
          const done = a.status === "pushed";
          // Complete = finished and its field manual (PDF) downloaded, which seals it.
          const complete = cleared(a);
          // Edited after it was finished and not re-checked: its PDF would be a DRAFT, which doesn't seal. Send them back in.
          const recheck = done && !complete && needsCheck.has(a.builder.slug);
          const toPush = done && !complete && !recheck && needsPush.has(a.builder.slug);
          const live = a.status === "in_progress" || (a.status === "open" && i === nextCore) || (done && !complete);
          const nextOp = i + 1 < core.length ? { name: `${i + 2}. ${opOf(core[i + 1], i + 1).name.toUpperCase()}`, href: `${base}/b/${core[i + 1].builder.slug}` } : null;
          const prev = i > 0 ? `${i}. ${opOf(core[i - 1], i - 1).name.toUpperCase()}` : "";
          const href = `${base}/b/${a.builder.slug}`;
          return (
            <li
              key={a.builder.id}
              className={`relative flex min-h-[300px] flex-col gap-3.5 overflow-hidden rounded-md border p-6 ${i === 6 && core.length === 7 && !extras.length ? "sm:[grid-column:span_2]" : ""}`}
              style={{ background: PANEL, borderColor: complete ? "#22c55e" : live ? RED : LINE /* cleared wins, even with a chat still open */ }}
            >
              <div className="flex justify-between" style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: DIM }}>
                <span>
                  FILE 0{i + 1}
                  {op.phase ? ` · ${op.phase}` : ""}
                </span>
                <span style={{ color: complete ? GRN : locked ? DIM : RED }}>
                  {complete ? "CLEARED" : locked ? "SEALED" : recheck ? "ACTIVE" : done ? "DONE" : a.status === "in_progress" ? "ACTIVE" : "READY"}
                </span>
              </div>

              <div>
                <div style={{ ...MONO, fontSize: 12, letterSpacing: "0.16em", color: DIM }}>OPERATION</div>
                <h3 title={shortName(a.builder.name)} style={{ ...OSW, fontWeight: 700, fontSize: 36, lineHeight: 1.05, overflowWrap: "anywhere", color: locked ? "#5f6876" : "#e6e9ee" }}>{`${i + 1}.\u00a0${op.name}`}</h3>
              </div>
              {locked ? (
                <div aria-hidden="true" className="relative flex flex-col gap-2 pt-1">
                  <div style={{ height: 14, width: "92%", background: "#262d38" }} />
                  <div style={{ height: 14, width: "64%", background: "#262d38" }} />
                  <span className="absolute top-3 right-1 opacity-85">
                    <Stamp color={RED} rotate={-10} size={14}>
                      CLASSIFIED
                    </Stamp>
                  </span>
                </div>
              ) : complete ? (
                <div className="relative pt-1">
                  <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "#8b95a5" }}>{op.objective}</p>
                  <span className="absolute top-3 right-1 opacity-90">
                    <Stamp color={GRN} rotate={-10} size={14} bg={PANEL}>
                      OPERATION COMPLETE
                    </Stamp>
                  </span>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "#c3cad6" }}>{op.objective}</p>
              )}
              <div className="mt-auto">
                {locked ? (
                  <div
                    className="flex min-h-[48px] items-center justify-center rounded px-3 text-center"
                    style={{ border: "1px dashed #2a313c", color: DIM, ...MONO, fontSize: 12, letterSpacing: "0.06em" }}
                  >
                    {prev && /finish/i.test(a.waitingOn ?? "") ? `LOCKED UNTIL ${prev}` : (a.waitingOn ?? "Locked").toUpperCase()}
                  </div>
                ) : complete ? (
                  <a
                    href={nextOp ? nextOp.href : "#mission-02"}
                    className="flex min-h-[48px] items-center justify-center rounded px-3 py-2 text-center"
                    style={{ border: `1px solid #22c55e`, color: GRN, ...MONO, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", lineHeight: 1.4 }}
                  >
                    {nextOp ? `OPERATION COMPLETE. PROCEED TO ${nextOp.name}.` : "DONE WITH MISSION 1. PROCEED TO MISSION 2."}
                  </a>
                ) : null}
                {/* Only when a card was really built: an operation cleared by VFDA without one has no field manual. */}
                {complete && a.interview?.card && (
                  <a
                    href={`${href}/card/pdf`}
                    className="mt-2 flex items-center justify-center py-1 text-center underline"
                    style={{ color: "#8b95a5", ...MONO, fontSize: 11, letterSpacing: "0.06em" }}
                  >
                    DOWNLOAD FIELD MANUAL AGAIN ↓
                  </a>
                )}
                {locked || complete ? null : toPush ? (
                  <a
                    href={`${href}/card`}
                    className="flex h-12 items-center justify-center rounded"
                    style={{ background: RED, color: "#12060a", ...MONO, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em" }}
                  >
                    PUSH TO TRELLO
                  </a>
                ) : recheck ? (
                  <a
                    href={href}
                    className="flex h-12 items-center justify-center rounded"
                    style={{ background: RED, color: "#12060a", ...MONO, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em" }}
                  >
                    FINISH THE DEBRIEF
                  </a>
                ) : done ? (
                  <>
                  <p className="mb-2 text-center" style={{ margin: "0 0 8px", fontSize: 13, lineHeight: 1.4, color: "#f87171" }}>
                    One step left: download your field manual to clear this operation.
                  </p>
                  <SealDownload
                    href={`${href}/card/pdf`}
                    className="flex h-12 items-center justify-center rounded"
                    style={{ background: "#22c55e", color: "#04140a", ...MONO, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em" }}
                  >
                    DOWNLOAD FIELD MANUAL ↓
                  </SealDownload>
                  </>
                ) : (
                  <a
                    href={href}
                    className="flex h-12 items-center justify-center rounded"
                    style={{ background: RED, color: "#12060a", ...MONO, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em" }}
                  >
                    {a.status === "in_progress" ? "CONTINUE DEBRIEF" : "START DEBRIEF"}
                  </a>
                )}
              </div>
            </li>
          );
        })}
        {extras.map((a) => {
          const op = EXTRA_OPS[a.builder.slug] ?? { name: shortName(a.builder.name), phase: "OPTIONAL", objective: a.version?.blurb ?? "" };
          const locked = a.status === "locked";
          const done = a.status === "pushed";
          const toPush = done && needsPush.has(a.builder.slug);
          const recheck = done && needsCheck.has(a.builder.slug);
          const complete = done && !toPush && !recheck;
          const href = `${base}/b/${a.builder.slug}`;
          const btn = { ...MONO, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em" } as CSSProperties;
          return (
            <li
              key={a.builder.id}
              className="relative flex min-h-[300px] flex-col gap-3.5 overflow-hidden rounded-md border p-6"
              style={{ background: PANEL, borderColor: complete ? "#22c55e" : a.status === "in_progress" || toPush || recheck ? RED : LINE, borderStyle: complete ? "solid" : "dashed" }}
            >
              <div className="flex justify-between" style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: DIM }}>
                <span>OPTIONAL FILE</span>
                <span style={{ color: complete ? GRN : locked ? DIM : RED }}>
                  {complete ? "CLEARED" : locked ? "SEALED" : done || a.status === "in_progress" ? "ACTIVE" : "COMING SOON"}
                </span>
              </div>
              <div>
                <div style={{ ...MONO, fontSize: 12, letterSpacing: "0.16em", color: DIM }}>OPERATION</div>
                <h3 title={shortName(a.builder.name)} style={{ ...OSW, fontWeight: 700, fontSize: 36, lineHeight: 1.05, overflowWrap: "anywhere", color: locked ? "#5f6876" : "#e6e9ee" }}>{op.name}</h3>
              </div>
              <div className="relative pt-1">
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: complete ? "#8b95a5" : "#c3cad6" }}>{op.objective}</p>
                {complete && (
                  <span className="absolute top-3 right-1 opacity-90">
                    <Stamp color={GRN} rotate={-10} size={14} bg={PANEL}>
                      OPERATION COMPLETE
                    </Stamp>
                  </span>
                )}
              </div>
              <p style={{ margin: 0, ...MONO, fontSize: 11, letterSpacing: "0.08em", color: DIM }}>FOR OFFICES THAT BILL INSURANCE OR WANT BILLING HANDLED. NOT NEEDED FOR MISSION 02.</p>
              <div className="mt-auto">
                {locked ? (
                  <div className="flex min-h-[48px] items-center justify-center rounded px-3 text-center" style={{ border: "1px dashed #2a313c", color: DIM, ...MONO, fontSize: 12, letterSpacing: "0.06em" }}>
                    {(a.waitingOn ?? "Locked").toUpperCase()}
                  </div>
                ) : toPush ? (
                  <a href={`${href}/card`} className="flex h-12 items-center justify-center rounded" style={{ background: RED, color: "#12060a", ...btn }}>
                    PUSH TO TRELLO
                  </a>
                ) : recheck ? (
                  <a href={href} className="flex h-12 items-center justify-center rounded" style={{ background: RED, color: "#12060a", ...btn }}>
                    FINISH THE DEBRIEF
                  </a>
                ) : complete ? (
                  <a href={`${href}/card`} className="flex h-12 items-center justify-center rounded" style={{ border: "1px solid #22c55e", color: GRN, ...btn }}>
                    VIEW YOUR CARD
                  </a>
                ) : a.status === "in_progress" ? (
                  <a href={href} className="flex h-12 items-center justify-center rounded" style={{ background: RED, color: "#12060a", ...btn }}>
                    CONTINUE DEBRIEF
                  </a>
                ) : (
                  // Not released yet: shown so offices know it's coming.
                  <div className="flex h-12 items-center justify-center rounded" style={{ border: "1px dashed #2a313c", color: DIM, ...btn }}>
                    COMING SOON
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>


      {/* Mission 02: set up & pre-hire */}
      <SectionHead
        kicker="MISSION 02 · BUILD THE SAFEHOUSE"
        title="Build the safehouse"
        sub="Everything they'll run on, secured before day one. Like they work down the hall."
        note={s1Gate ? `${s2 + (ready ? 1 : 0)}/${STAGE2_KEYS.length + 1} OBJECTIVES CLEARED` : "SEALED UNTIL MISSION 01 IS COMPLETE"}
      />
      <div id="mission-02" />
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        {STAGE2.map((g, gi) => {
          const doneCount = g.steps.filter((s) => steps.has(s.key)).length;
          const open = dossierOpen(gi);
          // The last dossier ends with the final interview (the readiness check with Dr. Matt) before hire.
          const last = gi === STAGE2.length - 1;
          const complete = open && doneCount === g.steps.length && (!last || ready); // a locked dossier never shows as cleared
          const hasNext = open && !complete;
          const nextD = STAGE2[gi + 1];
          return (
            <section
              key={g.code}
              aria-label={g.name}
              className="relative flex min-h-[300px] flex-col gap-3 rounded-md border p-6"
              style={{ background: PANEL, borderColor: hasNext ? RED : complete ? "#22c55e" : LINE }}
            >
              <div className="flex justify-between" style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: DIM }}>
                <span>DOSSIER {g.code}</span>
                <span style={{ color: complete ? GRN : open ? DIM : DIM }}>{complete ? "CLEARED" : open ? `${doneCount + (last && ready ? 1 : 0)}/${g.steps.length + (last ? 1 : 0)}` : "SEALED"}</span>
              </div>
              <h3 style={{ ...OSW, fontWeight: 700, fontSize: 30, lineHeight: 1.05, color: open ? "#e6e9ee" : "#5f6876" }}>{g.name}</h3>
              {open ? (
                <div className="relative flex flex-col">
                  {g.steps.map((s) => {
                    const done = steps.has(s.key);
                    const next = s.key === nextS2?.key;
                    // A and B: every step opens with its dossier. C: one step at a time.
                    const stepOpen = stage2Open(s.key, s1Gate, steps);
                    if (s.mode === "read")
                      return (
                        <div key={s.key} className="flex flex-col gap-1.5">
                          {/* The row itself doesn't tick: the doctor confirms with "I've read it" below, after opening the card. */}
                          <StepRow step={s} done={done} next={next} open={false} canUndo={false} action={tick(s.key)} />
                          {stepOpen && !done && !!s.brief?.length && (
                            <div className="flex flex-col gap-1 pl-[30px]" style={{ fontSize: 13.5, lineHeight: 1.45, color: "#aab3c2" }}>
                              <span>{s.brief[0]}</span>
                              {s.brief.length > 1 && (
                                <ul className="flex list-disc flex-col gap-0.5 pl-4">
                                  {s.brief.slice(1).map((b) => (
                                    <li key={b}>{b}</li>
                                  ))}
                                </ul>
                              )}
                              {(readCards[s.key] ?? boardUrl) && (
                                <a href={readCards[s.key] ?? boardUrl} target="_blank" rel="noreferrer" style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", color: RED }}>
                                  {readCards[s.key] ? "OPEN THE CARD ON TRELLO ↗" : "OPEN YOUR TRELLO BOARD ↗"}
                                </a>
                              )}
                              <ReadTick action={tick(s.key)} />
                            </div>
                          )}
                        </div>
                      );
                    return <SafehouseRow key={s.key} step={s} entry={safehouse.get(s.key)} done={done} next={next} open={stepOpen} base={base} bookUrl={readinessUrl} />;
                  })}
                  {last && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex min-h-[34px] items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex h-[18px] w-[18px] shrink-0 items-center justify-center"
                          style={{ border: `2px solid ${ready ? "#22c55e" : s2Steps ? RED : "#2f3742"}`, background: ready ? "#22c55e" : "transparent", boxSizing: "border-box", color: "#04140a", fontSize: 12, fontWeight: 700 }}
                        >
                          {ready ? "✓" : ""}
                        </span>
                        <span style={{ fontSize: 15, color: ready ? GRN : s2Steps ? "#e6e9ee" : DIM }}>Final interview with Dr. Matt</span>
                      </div>
                      {s2Steps && !ready && (
                        <div className="flex flex-col gap-1 pl-[30px]" style={{ fontSize: 13.5, lineHeight: 1.45, color: "#aab3c2" }}>
                          <span>15 minutes before you hire. Share your screen and Dr. Matt goes through every safehouse step with you. Book it, then tick it here and Mission 03 opens.</span>
                          <a href={`${base}/b/s2-modules/card`} style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", color: GRN }}>
                            YOUR WELCOME EMAIL TO YOUR VA: DOWNLOAD IT HERE →
                          </a>
                          {readinessUrl ? (
                            <a href={readinessUrl} target="_blank" rel="noreferrer" style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", color: RED }}>
                              BOOK YOUR FINAL INTERVIEW ↗
                            </a>
                          ) : (
                            <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", color: RED }}>YOUR VFDA COACH WILL REACH OUT TO BOOK IT</span>
                          )}
                          <ReadTick action={tick(READINESS_KEY)} label="I'VE BOOKED IT ✓" />
                        </div>
                      )}
                    </div>
                  )}
                  {/* Below the steps, not over them, so it never covers a step name or its buttons. */}
                  {complete && (
                    <span className="pointer-events-none mt-4 self-end opacity-90">
                      <Stamp color={GRN} rotate={-6} size={14} bg={PANEL}>
                        DOSSIER COMPLETE
                      </Stamp>
                    </span>
                  )}
                  {/* One download per dossier: all its setup PDFs in one file. */}
                  {complete && g.steps.some((s) => s.mode !== "read" && safehouse.get(s.key)?.interview?.card) && (
                    <a href={`${base}/dossier/${g.code}/pdf`} className="mt-3 self-start no-underline hover:opacity-85" style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", color: GRN }}>
                      DOWNLOAD DOSSIER {g.code} (ALL SETUP PDFS) ↓
                    </a>
                  )}
                </div>
              ) : s1Gate ? (
                // Mission 02 is open but this dossier isn't yet: show what's ahead, nothing to click.
                <div className="flex flex-col">
                  {g.steps.map((s) => (
                    <div key={s.key} className="flex min-h-[34px] items-center gap-3" title={s.real}>
                      <span aria-hidden="true" className="h-[18px] w-[18px] shrink-0" style={{ border: "2px solid #2f3742", boxSizing: "border-box" }} />
                      <span style={{ fontSize: 15, color: DIM }}>{s.name}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div aria-hidden="true" className="relative flex flex-col gap-2.5 pt-1">
                  {g.steps.map((s, k) => (
                    <div key={s.key} style={{ height: 14, width: `${[88, 70, 80, 62, 75][k % 5]}%`, background: "#262d38" }} />
                  ))}
                  <span className="absolute top-3 right-1 opacity-85">
                    <Stamp color={RED} rotate={-10} size={14}>
                      CLASSIFIED
                    </Stamp>
                  </span>
                </div>
              )}
              <div className="mt-auto">
                {!open ? (
                  <div className="flex min-h-[48px] items-center justify-center rounded px-3 text-center" style={{ border: "1px dashed #2a313c", color: DIM, ...MONO, fontSize: 12, letterSpacing: "0.06em" }}>
                    {lockedUntil(gi)}
                  </div>
                ) : complete && nextD && !dossierOpen(gi + 1) ? (
                  <div className="flex min-h-[48px] items-center justify-center rounded px-3 py-2 text-center" style={{ border: "1px solid #22c55e", color: GRN, ...MONO, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", lineHeight: 1.4 }}>
                    {`DOSSIER COMPLETE. ${nextD.name.toUpperCase()} ${lockedUntil(gi + 1).replace(/^LOCKED UNTIL/, "OPENS WHEN")}.`}
                  </div>
                ) : complete ? (
                  <a
                    href={nextD ? `#dossier-${nextD.code}` : "#mission-03"}
                    className="flex min-h-[48px] items-center justify-center rounded px-3 py-2 text-center"
                    style={{ border: "1px solid #22c55e", color: GRN, ...MONO, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", lineHeight: 1.4 }}
                  >
                    {nextD ? `DOSSIER COMPLETE. PROCEED TO ${nextD.name.toUpperCase()}.` : "DONE WITH MISSION 2. PROCEED TO MISSION 3."}
                  </a>
                ) : (
                  <div className="flex min-h-[48px] items-center justify-center rounded px-3 text-center" style={{ border: `1px solid ${RED}`, color: "#f87171", ...MONO, fontSize: 12, letterSpacing: "0.06em" }}>
                    {(() => {
                      if (last && doneCount === g.steps.length) return "LAST: YOUR FINAL INTERVIEW WITH DR. MATT";
                      // A built setup guide whose checklist isn't ticked is what's holding the next step: name it.
                      if (g.code !== "C") return "WORK THESE IN ANY ORDER. TICK EACH CHECKLIST TO CLEAR THE DOSSIER";
                      const waiting = g.steps.find((s) => s.mode === "debrief" && !steps.has(s.key) && stage2Open(s.key, s1Gate, steps) && safehouse.get(s.key)?.interview?.card);
                      return waiting ? `NEXT STEP OPENS WHEN YOU TICK THE CHECKLIST ON ${waiting.name.toUpperCase()}` : "EACH STEP OPENS WHEN THE ONE BEFORE IT IS DONE";
                    })()}
                  </div>
                )}
              </div>
              <span id={`dossier-${g.code}`} className="absolute -top-24" aria-hidden="true" />
            </section>
          );
        })}
      </div>
      {/* Final interview passed: the office is cleared to hire (Mission 03 opens below). */}
      {s2Done && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-5 rounded-md border px-7 py-6" style={{ background: PANEL, borderColor: GRN }}>
          <div>
            <div style={{ ...OSW, fontWeight: 700, fontSize: 30 }}>Cleared for recruitment</div>
            <div className="mt-1" style={{ fontSize: 15, color: DIM }}>
              {sysDone
                ? "Final interview booked. Your system is 100% built and your office is cleared to hire its human asset. Mission 03 is open."
                : `Final interview booked. Your office is cleared to hire its human asset and Mission 03 is open. Finish your remaining Mission 01 operations above (${s1}/${core.length} cleared).`}
            </div>
          </div>
          <Stamp color={GRN} size={14}>
            GRANTED
          </Stamp>
        </div>
      )}

      {/* Mission 03: hire & onboard */}
      <div id="mission-03" />
      <SectionHead
        kicker="MISSION 03 · RECRUIT YOUR ASSET"
        title="Your asset goes live"
        note={s2Done ? `${s3}/${s3Total} OBJECTIVES CLEARED` : "SEALED UNTIL MISSION 02 IS COMPLETE"}
      />
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        {[
          {
            code: "FILE R-1 · SELECTION",
            name: "Recruit your asset",
            desc: "We know the tells that separate good from great. You make the final call.",
            weeks: [{ label: "", list: [HIRE, WELCOME_SENT], quizWeek: 0 }],
            open: s2Done,
            active: s2Done && !hired,
            cleared: s2Done && hired,
            count: "",
            lockedNote: "LOCKED UNTIL MISSION 02 IS COMPLETE",
          },
          {
            code: "FILE R-2 · TRAINING",
            name: "Field training",
            desc: "Deep cover: sounds like they've worked your front desk for years.",
            weeks: QUIZ_WEEKS.map((w) => ({ label: w.label.toUpperCase(), list: [] as Step[], quizWeek: w.week })),
            open: s2Done && hired,
            active: s2Done && hired && ob < QUIZ_WEEKS.length,
            cleared: s2Done && hired && ob === QUIZ_WEEKS.length,
            count: ` ${ob}/${QUIZ_WEEKS.length}`,
            lockedNote: s2Done ? "LOCKED UNTIL YOUR ASSET IS HIRED AND HAS THEIR LOGINS" : "LOCKED UNTIL MISSION 02 IS COMPLETE",
          },
        ].map((c) => {
          return (
            <section
              key={c.code}
              aria-label={c.name}
              className="flex flex-col gap-3.5 rounded-md border p-7"
              style={{ background: PANEL, borderColor: c.active ? RED : c.cleared ? "#22c55e" : LINE }}
            >
              <div className="flex justify-between" style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: DIM }}>
                <span>{c.code}</span>
                <span style={{ color: c.cleared ? GRN : c.active ? RED : DIM }}>{c.cleared ? "CLEARED" : c.active ? `ACTIVE${c.count}` : "SEALED"}</span>
              </div>
              <h3 style={{ ...OSW, fontWeight: 700, fontSize: 36, lineHeight: 1.05, color: c.open ? "#e6e9ee" : "#5f6876" }}>{c.name}</h3>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "#c3cad6" }}>{c.desc}</p>
              {!c.open && (
                <>
                  <div aria-hidden="true" className="relative flex flex-col gap-2.5 pt-1">
                    {[88, 70, 80].map((w, k) => (
                      <div key={k} style={{ height: 14, width: `${w}%`, background: "#262d38" }} />
                    ))}
                    <span className="absolute top-3 right-1 opacity-85">
                      <Stamp color={RED} rotate={-10} size={14}>
                        CLASSIFIED
                      </Stamp>
                    </span>
                  </div>
                  <div className="mt-auto flex min-h-[48px] items-center justify-center rounded px-3 text-center" style={{ border: "1px dashed #2a313c", color: DIM, ...MONO, fontSize: 12, letterSpacing: "0.06em" }}>
                    {c.lockedNote}
                  </div>
                </>
              )}
              {c.open && c.weeks.map((w) => (
                <div key={w.label || "steps"} className="flex flex-col">
                  {w.label && <div style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: "#f87171", marginTop: 4 }}>{w.label}</div>}
                  {w.list.map((s) => {
                    const done = steps.has(s.key);
                    const next = c.open && s.key === nextS3?.key;
                    const stepOpen = c.open && (s.key !== WELCOME_SENT.key || steps.has(HIRE.key));
                    return <StepRow key={s.key} step={s} done={done} next={next} open={stepOpen} action={tick(s.key)} />;
                  })}
                  {/* The C-4 welcome email, as a Word file to edit and send, in Recruit your asset from the moment it opens
                      (after the final interview). An older C-4 without a saved email goes to its page, which writes it. */}
                  {w.list.includes(WELCOME_SENT) && (
                    <a
                      href={safehouse.get("s2-modules")?.interview?.messages?.some((m) => m.kind === "email") ? `${base}/welcome-email` : `${base}/b/s2-modules/card`}
                      className="mt-1 pl-[30px] no-underline hover:opacity-85"
                      style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", color: GRN }}
                    >
                      DOWNLOAD YOUR WELCOME EMAIL (WORD FILE) ↓
                    </a>
                  )}
                  {w.quizWeek > 0 && <WeekReports vas={quizzes} week={w.quizWeek} base={base} />}
                </div>
              ))}
            </section>
          );
        })}
      </div>

      {/* Monthly ops (Dr. Matt's canvas design): standing intel, the year-one release schedule, seasonal ops.
          Display only for now, except Shadow and the planners VFDA has released for this office. */}
      {(() => {
        const plannerBy = new Map(planners.map((a) => [a.builder.slug, a]));
        const SCHEDULE: { name: string; role: string; power: string; slug?: string }[] = [
          { name: "Shadow", role: "HANDOFF", power: "Your first 30 days live. We hand off, then shadow: your asset is tested in the field until they are solid." },
          { name: "Cold Case", role: "REACTIVATION", power: "Patients who drifted away, found and brought back in." },
          { name: "Money Trail", role: "COLLECTIONS", power: "Unpaid balances and stuck claims, tracked down every month." },
          { name: "Intercept", role: "NEW LEADS", power: "Every new lead and missed call followed up before it goes cold." },
          { name: "Full Term", role: "CARE PLANS", power: "Patients who start a care plan, finish it." },
          { name: "Inner Circle", role: "REFERRALS", power: BONUS.kova.power, slug: "kova" },
          { name: "Beacon", role: "GOOGLE", power: BONUS.beacon.power, slug: "beacon" },
          { name: "Ground Game", role: "SOCIAL", power: BONUS.flux.power, slug: "flux" },
          { name: "Dispatch", role: "PATIENT EMAIL", power: "One message a month that keeps your office top of mind." },
          { name: "Alliance", role: "REFERRAL PARTNERS", power: BONUS.axel.power, slug: "axel" },
          { name: "Embassy", role: "COMMUNITY", power: "Puts your office in front of local employers and groups." },
          { name: "Rally Point", role: "EVENTS", power: "An in-office event that brings patients and their friends through the door." },
        ];
        const months = SCHEDULE.map((m, i) => {
          const planner = m.slug ? plannerBy.get(m.slug) : undefined;
          // Nothing released for now: only Shadow (the handoff) opens, when field training is done.
          const on = i === 0 ? shadowOpen : false;
          return { ...m, i, planner, on };
        });
        // Pick-your-own: only the handoff (Shadow) is fixed. Every other op is a training the doctor picks, one a month (in development).
        const nextIdx = months[0].on ? -1 : 0;
        const SHOW_STANDING = false;
        const STANDING = [
          { name: "Sitrep", role: "MONTHLY REPORT", power: "Your numbers on one page, every month: visits, new patients, collections, no-shows.", from: 2, freq: "MONTHLY" },
          { name: "Internal Affairs", role: "QUALITY CHECK", power: "Your asset's work audited and scored, with what to fix.", from: 3, freq: "MONTHLY" },
          { name: "Live Fire", role: "2 TRAININGS A MONTH", power: "Two new trainings a month, built from your own Lab manuals, so your asset drills on how your office runs.", from: 4, freq: "2X MONTHLY" },
        ];
        const tag = { ...MONO, fontSize: 12, letterSpacing: "0.14em", color: DIM } as CSSProperties;
        return (
          <>
            <SectionHead kicker="BONUS · ONE TRAINING A MONTH" title="Monthly ops" plainNote note="It starts with a 30-day handoff. Then you pick one training a month. Your asset learns the skill without you teaching it." />
            {/* Collapsed by default; opens on its own while the Shadow is running so it's easy to find. */}
            <details className="group" open={shadowOpen && !shadowDone}>
              <summary
                className="mb-5 flex cursor-pointer list-none items-center justify-between gap-3 rounded px-4 py-3 [&::-webkit-details-marker]:hidden"
                style={{ border: `1px solid ${LINE}`, background: PANEL, ...MONO, fontSize: 13, letterSpacing: "0.14em", color: "#c3cad6" }}
              >
                <span>
                  <span aria-hidden="true" className="mr-2 inline-block group-open:hidden" style={{ color: "#f87171" }}>
                    ▸
                  </span>
                  <span aria-hidden="true" className="mr-2 hidden group-open:inline-block" style={{ color: "#f87171" }}>
                    ▾
                  </span>
                  {SHOW_STANDING ? "STANDING INTEL · " : ""}TRAINING MENU · SEASONAL OPS
                </span>
                <span style={{ color: DIM }}>
                  <span className="group-open:hidden">SHOW</span>
                  <span className="hidden group-open:inline">HIDE</span>
                </span>
              </summary>

            {/* Standing intel (Sitrep, Internal Affairs, Live Fire) is hidden for now. Set SHOW_STANDING to true to bring it back. */}
            {SHOW_STANDING && (
            <>
            <div className="mb-3.5 flex items-center gap-2.5" style={{ ...MONO, fontSize: 13, letterSpacing: "0.16em", color: GRN }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: GRN, boxShadow: `0 0 10px ${GRN}` }} />
              STANDING INTEL · DELIVERED EVERY MONTH
            </div>
            <ul className="mb-12 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
              {STANDING.map((st, i) => (
                <li key={st.name} className="relative flex min-h-[230px] flex-col gap-3 overflow-hidden rounded-md px-6 pt-[26px] pb-[22px]" style={{ background: PANEL, border: "1px dashed #2a313c" }}>
                  <div aria-hidden="true" className="absolute inset-x-0 top-0" style={{ height: 3, background: "#2a313c" }} />
                  <div className="flex items-center justify-between gap-3" style={tag}>
                    <span>
                      FEED 0{i + 1} · {st.role}
                    </span>
                    <span style={{ border: `1px solid ${DIM}`, padding: "2px 8px", whiteSpace: "nowrap" }}>FROM MONTH 0{st.from}</span>
                  </div>
                  <h3 style={{ ...OSW, fontWeight: 700, fontSize: 36, lineHeight: 1.05, color: "#c3cad6" }}>{st.name}</h3>
                  <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "#aab3c2" }}>{st.power}</p>
                  <div className="mt-auto flex justify-between border-t pt-3" style={{ ...MONO, fontSize: 11, letterSpacing: "0.12em", color: DIM, borderColor: LINE }}>
                    <span>FREQ · {st.freq}</span>
                    <span>CHANNEL · SLACK</span>
                  </div>
                </li>
              ))}
            </ul>
            </>
            )}

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3" style={{ ...MONO, fontSize: 13, letterSpacing: "0.16em" }}>
              <span style={{ color: "#f87171" }}>TRAINING MENU · PICK ONE A MONTH</span>
              <span style={{ color: DIM }}>AFTER THE 30-DAY HANDOFF</span>
            </div>
            <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(270px,1fr))]">
              {months.map((m) => {
                const next = m.i === nextIdx;
                const open = m.on || next;
                const latest = m.planner ? [...m.planner.sops].sort((x, y) => y.seq - x.seq)[0] : undefined;
                return (
                  <li
                    key={m.name}
                    className="relative flex min-h-[250px] flex-col gap-3 overflow-hidden rounded-md px-6 py-[22px]"
                    style={{ background: m.on ? PANEL : "#0b0e12", border: `1px ${open ? "solid" : "dashed"} ${m.on ? "#22c55e" : next ? RED : "#2a313c"}` }}
                  >
                    <div className="flex items-baseline justify-between gap-2" style={tag}>
                      <span>{m.i === 0 ? "MONTH 01" : "TRAINING"}</span>
                      <span style={{ color: m.on ? GRN : "#f87171" }}>
                        {m.on ? (m.i === 0 ? (shadowDone ? "CLEARED" : "DAYS 1-30") : "ACTIVE") : next ? "FIRST UP" : "IN DEVELOPMENT"}
                      </span>
                    </div>
                    <div>
                      <div style={{ ...MONO, fontSize: 11, letterSpacing: "0.16em", color: DIM }}>{m.role}</div>
                      <h3 className="mt-0.5" style={{ ...OSW, fontWeight: 700, fontSize: 36, lineHeight: 1.05, color: open ? "#e6e9ee" : "#5f6876" }}>
                        {m.name}
                      </h3>
                    </div>
                    <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: open ? "#aab3c2" : "#7d8594" }}>{m.power}</p>
                    <div className="mt-auto flex flex-col gap-2">
                      {m.i === 0 && shadowOpen && (
                        <a
                          href={`${base}/shadow`}
                          className="flex h-11 items-center justify-center rounded no-underline"
                          style={shadowDone ? { border: "1px solid #22c55e", color: GRN, ...MONO, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em" } : { background: "#22c55e", color: "#04140a", ...MONO, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em" }}
                        >
                          {shadowDone ? "SHADOW COMPLETE ✓" : shadowPassed ? "CONTINUE SHADOW" : "OPEN SHADOW"}
                        </a>
                      )}
                      {m.planner && m.on && (
                        <>
                          {latest && latest.status !== "pushed" ? (
                            <a
                              href={`${base}/b/${sopKey(m.planner.builder.slug, latest.seq)}`}
                              className="flex h-11 items-center justify-center rounded"
                              style={{ background: RED, color: "#12060a", ...MONO, fontSize: 12, fontWeight: 600, letterSpacing: "0.06em" }}
                            >
                              CONTINUE {sopTitle(latest, "Plan").toUpperCase()}
                            </a>
                          ) : (
                            <form action={startSopAction.bind(null, m.planner.builder.slug, clinicId, base)}>
                              <button type="submit" className="h-11 w-full cursor-pointer rounded border-0" style={{ background: RED, color: "#12060a", ...MONO, fontSize: 12, fontWeight: 600, letterSpacing: "0.04em" }}>
                                START THIS MONTH&apos;S OP
                              </button>
                            </form>
                          )}
                          {m.planner.sops.length > 0 && (
                            <a href={`${base}/b/${m.planner.builder.slug}`} className="text-center hover:underline" style={{ fontSize: 14, fontWeight: 500, color: "#f87171" }}>
                              View my saved plans ({m.planner.sops.length})
                            </a>
                          )}
                        </>
                      )}
                      <div className="border-t pt-3" style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", borderColor: LINE, color: m.on ? GRN : next ? "#f87171" : DIM }}>
                        {m.on ? (m.i === 0 ? (shadowOpen ? `${shadowPassed}/${SHADOW_KEYS.length} DRILLS PASSED` : "STARTS AT HANDOFF") : "RUNNING EVERY MONTH") : m.i === 0 ? "STARTS WHEN FIELD TRAINING IS DONE" : "COMING SOON · YOU PICK THE SKILL"}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-7" style={{ ...MONO, fontSize: 13, letterSpacing: "0.16em", color: "#fbbf24" }}>
              SEASONAL OPS · RECURRING
            </div>
            <ul className="mt-3.5 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
              {[
                { name: "The Vault", note: "Your playbook reviewed and updated, card by card.", when: "EVERY QUARTER" },
              ].map((x) => (
                <li key={x.name} className="flex items-center justify-between gap-4 rounded-md px-6 py-5" style={{ background: PANEL, border: "1px dashed #3a4350" }}>
                  <div>
                    <h3 style={{ ...OSW, fontWeight: 700, fontSize: 26, lineHeight: 1.1 }}>{x.name}</h3>
                    <p style={{ margin: "4px 0 0", fontSize: 15, color: "#aab3c2" }}>{x.note}</p>
                  </div>
                  <span className="shrink-0" style={{ ...MONO, fontWeight: 600, fontSize: 12, letterSpacing: "0.12em", color: "#fbbf24", border: "2px solid #fbbf24", padding: "6px 10px" }}>
                    {x.when}
                  </span>
                </li>
              ))}
            </ul>
            </details>
          </>
        );
      })()}

      {(
        <>
          <div className="mt-20 mb-3.5 border-t pt-7" style={{ ...MONO, fontSize: 13, letterSpacing: "0.16em", color: "#fdba74", borderColor: LINE }}>
            SPECIAL EQUIPMENT · AVAILABLE ANY TIME
          </div>
          <ul className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        {/* The Lab: the custom SOP builder(s) */}
        {labs.map((a, j) => {
          const locked = a.status === "locked";
          return (
            <li key={a.builder.id} className="flex min-h-[300px] flex-col gap-3.5 rounded-md border p-6" style={{ background: "#14100c", borderColor: "#f97316" }}>
              <div className="flex justify-between" style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: "#fdba74" }}>
                <span>EQUIPMENT 0{j + 1}</span>
                <span>{locked ? "SEALED" : "OPEN"}</span>
              </div>
              <div>
                <div style={{ ...MONO, fontSize: 12, letterSpacing: "0.16em", color: DIM }}>SPECIAL EQUIPMENT</div>
                <h3 style={{ ...OSW, fontWeight: 700, fontSize: 44, lineHeight: 1.05, color: "#fb923c" }}>The Lab</h3>
              </div>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "#c3cad6" }}>Only your office does it. Now your asset can too.</p>
              <div className="mt-auto flex flex-col gap-2.5">
                {locked ? (
                  <div className="rounded px-3 py-3 text-center" style={{ border: "1px dashed #2a313c", color: DIM, ...MONO, fontSize: 12 }}>
                    {(a.waitingOn ?? "Locked").toUpperCase()}
                  </div>
                ) : (
                  <form action={startSopAction.bind(null, a.builder.slug, clinicId, base)}>
                    <button
                      type="submit"
                      className="h-12 w-full cursor-pointer rounded border-0"
                      style={{ background: "#f97316", color: "#140a02", ...MONO, fontSize: 14, fontWeight: 600, letterSpacing: "0.08em" }}
                    >
                      REQUEST NEW GEAR
                    </button>
                  </form>
                )}
                {!locked && (
                  <a href={`${base}/b/${a.builder.slug}`} className="text-center underline hover:text-[#fca5a5]" style={{ fontSize: 14, fontWeight: 500, color: "#f87171" }}>
                    Open my kit
                  </a>
                )}
              </div>
            </li>
          );
        })}
        {/* Standing Orders: the employee handbook builder (supabase/add-standing-orders.sql). */}
        <li className="flex min-h-[300px] flex-col gap-3.5 rounded-md border p-6" style={{ background: "#14100c", borderColor: "#f97316" }}>
          <div className="flex justify-between" style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: "#fdba74" }}>
            <span>EQUIPMENT 0{labs.length + 1}</span>
            <span>{handbook?.status === "locked" ? "SEALED" : handbook?.status === "pushed" ? "ON FILE" : "OPEN"}</span>
          </div>
          <div>
            <div style={{ ...MONO, fontSize: 12, letterSpacing: "0.16em", color: DIM }}>EMPLOYEE HANDBOOK</div>
            <h3 style={{ ...OSW, fontWeight: 700, fontSize: 44, lineHeight: 1.05, color: "#fb923c" }}>Standing Orders</h3>
          </div>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "#c3cad6" }}>Start from field-tested examples. Finish with a handbook that is all yours.</p>
          <div className="mt-auto flex flex-col gap-2.5">
            {handbook && handbook.status !== "locked" ? (
              <>
                <a
                  href={`${base}/b/${handbook.builder.slug}`}
                  className="flex h-12 items-center justify-center rounded no-underline"
                  style={{ background: "#f97316", color: "#140a02", ...MONO, fontSize: 14, fontWeight: 600, letterSpacing: "0.08em" }}
                >
                  {handbook.status === "pushed" ? "UPDATE YOUR HANDBOOK" : handbook.status === "in_progress" ? "CONTINUE YOUR HANDBOOK" : "BUILD YOUR HANDBOOK"}
                </a>
                {handbook.interview?.card && (
                  <a href={`${base}/b/${handbook.builder.slug}`} className="text-center underline hover:text-[#fca5a5]" style={{ fontSize: 14, fontWeight: 500, color: "#f87171" }}>
                    View my drafts
                  </a>
                )}
              </>
            ) : handbook ? (
              <div className="rounded px-3 py-3 text-center" style={{ border: "1px dashed #2a313c", color: DIM, ...MONO, fontSize: 12 }}>
                {(handbook.waitingOn ?? "Locked").toUpperCase()}
              </div>
            ) : (
              <details>
                <summary
                  className="flex h-12 cursor-pointer list-none items-center justify-center rounded [&::-webkit-details-marker]:hidden"
                  style={{ background: "#f97316", color: "#140a02", ...MONO, fontSize: 14, fontWeight: 600, letterSpacing: "0.08em" }}
                >
                  BUILD YOUR HANDBOOK
                </summary>
                <p className="mt-2.5 text-center" style={{ fontSize: 14, color: "#c3cad6" }}>
                  VFDA is loading the field-tested examples. Your handbook builder opens here soon.
                </p>
              </details>
            )}
          </div>
        </li>
          </ul>
        </>
      )}
    </div>
  );
}

// Shadow: the VA's first 30 days live (Viktor's Show Me Path). One demo a day, passed by the doctor; each pass unlocks the next.
function BriefingRow({ b }: { b: ShadowBriefing }) {
  return (
    <div className="mb-2.5 flex flex-col gap-1 rounded px-3 py-2.5" style={{ background: "#141a21", border: "1px solid #2a3a55" }}>
      <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.14em", color: "#93c5fd" }}>BRIEFING {b.number} · 30 MIN</span>
      <a href={b.pdf} target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ ...MONO, fontSize: 12, fontWeight: 600, color: "#f87171" }}>
        BRIEFING PDF ↗
      </a>
    </div>
  );
}

export type ShadowBriefing = { number: number; week: number; before: number; pdf: string };
export function ShadowView({
  clinicName,
  steps,
  base,
  clinicId,
  open,
  briefings,
}: {
  clinicName: string;
  steps: Set<string>;
  base: string;
  clinicId?: string;
  open: boolean;
  briefings: ShadowBriefing[];
}) {
  const passed = SHADOW_KEYS.filter((k) => steps.has(k)).length;
  const done = passed === SHADOW_KEYS.length;
  const nextKey = open && !done ? SHADOW_KEYS[passed] : null;
  const lastKey = passed ? SHADOW_KEYS[passed - 1] : null;
  const back = `${base}/shadow`;
  return (
    <div className={`${oswald.variable} ${mono.variable} pb-20`} style={{ color: "#e6e9ee", fontFamily: "var(--font-inter), Inter, system-ui, sans-serif" }}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b py-5" style={{ borderColor: LINE, ...MONO, fontSize: 13, letterSpacing: "0.08em" }}>
        <a href={base} className="no-underline hover:underline" style={{ color: "#e6e9ee", fontWeight: 600 }}>
          ← COVERT OPERATIONS
        </a>
        <div style={{ color: DIM }}>AGENT FILE: {clinicName.toUpperCase()} · SHADOW</div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-6 pt-14 pb-8">
        <div className="max-w-[640px]">
          <div style={{ ...MONO, fontSize: 13, letterSpacing: "0.16em", color: "#4ade80" }}>MONTHLY OPS · HANDOFF · DAYS 1-30</div>
          <h1 className="mt-4" style={{ ...OSW, fontWeight: 700, fontSize: 72, lineHeight: 0.95 }}>
            Shadow
          </h1>
          <p className="mt-5" style={{ fontSize: 18, lineHeight: 1.55, color: "#aab3c2" }}>
            Your first 30 days live. One drill a day, written for your office from your asset&apos;s training results: they post a short Loom in your end-of-day Slack channel. Watch it, then pass it here. Each pass unlocks the next drill.
          </p>
          <div className="mt-5 rounded px-4 py-3" style={{ border: "1px solid #2a3a55", background: "#0e1522" }}>
            <div style={{ ...MONO, fontSize: 11, letterSpacing: "0.14em", color: "#93c5fd" }}>HOW IT RUNS</div>
            <ol className="mt-1.5 flex list-decimal flex-col gap-1 pl-5" style={{ fontSize: 15, lineHeight: 1.5, color: "#c3cad6" }}>
              <li>Briefing 1 as soon as field training is done: 30 minutes with your asset.</li>
              <li>Drills every day after that: send the drill, watch the Loom, pass it here.</li>
              <li>Briefings twice a week, each one right before the drills it prepares for.</li>
            </ol>
          </div>
          <p className="mt-3" style={{ fontSize: 15, lineHeight: 1.5, color: DIM }}>
            Already proven in Trello or a Loom? Pass it and move on. A pass is knowledge only: live phones, kiosk and payments still need their own sign-off.
          </p>
        </div>
        <div className="flex flex-col items-end gap-3">
          <div style={{ ...OSW, fontWeight: 700, fontSize: 64, lineHeight: 1 }}>
            {passed}
            <span style={{ fontSize: 32, color: DIM }}>/{SHADOW_KEYS.length}</span>
          </div>
          <Stamp color={done ? GRN : open ? RED : DIM} rotate={-4} size={12}>
            {done ? "SHADOW COMPLETE" : open ? "DRILLS PASSED" : "SEALED"}
          </Stamp>
        </div>
      </div>
      {!open && (
        <div className="mb-6 rounded-md border px-7 py-5" style={{ background: PANEL, borderColor: LINE, ...MONO, fontSize: 13, letterSpacing: "0.08em", color: DIM }}>
          SEALED UNTIL FIELD TRAINING IS DONE: ALL {QUIZ_WEEKS.length * 5} QUIZZES TAKEN.
        </div>
      )}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(270px,1fr))]">
        {SHADOW.map((w) => {
          const doneCount = w.steps.filter((s) => steps.has(s.key)).length;
          const hasNext = !!nextKey && w.steps.some((s) => s.key === nextKey);
          return (
            <section
              key={w.code}
              aria-label={`Week ${w.code}: ${w.name}`}
              className="flex flex-col gap-3 rounded-md border p-6"
              style={{ background: PANEL, borderColor: hasNext ? RED : doneCount === w.steps.length ? "#22c55e" : LINE, opacity: open ? 1 : 0.8 }}
            >
              <div className="flex justify-between" style={{ ...MONO, fontSize: 12, letterSpacing: "0.14em", color: DIM }}>
                <span>WEEK {w.code}</span>
                <span>
                  {doneCount}/{w.steps.length}
                </span>
              </div>
              <h2 style={{ ...OSW, fontWeight: 700, fontSize: 30, lineHeight: 1.05 }}>{w.name}</h2>
              <div className="flex flex-col">
                {w.steps.map((st) => {
                  const isNext = st.key === nextKey;
                  // A briefing sits right before the first drill it prepares for (steps.ts BRIEFINGS).
                  const here = briefings.find((x) => x.before === SHADOW_KEYS.indexOf(st.key) + 1);
                  return (
                    <div key={st.key} className="flex flex-col pb-2">
                      {here && <BriefingRow b={here} />}
                      <StepRow step={st} done={steps.has(st.key)} next={isNext} open={isNext} canUndo={st.key === lastKey} action={toggleStepAction.bind(null, st.key, clinicId, base, back)} />
                      <a
                        href={`${base}/shadow/drill/${SHADOW_KEYS.indexOf(st.key) + 1}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-[30px] inline-block hover:underline"
                        style={{ ...MONO, fontSize: 12, fontWeight: 600, color: isNext ? "#f87171" : "#b45353" }}
                      >
                        DRILL SHEET PDF ↗
                      </a>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
