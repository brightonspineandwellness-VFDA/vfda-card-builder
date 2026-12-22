import "server-only";
import { getCurrentUser } from "@/lib/auth";
import type { Db } from "@/lib/builders";
import { demoCallPdf, demoQuizPdf } from "@/lib/demo-pdf";
import { createAdminClient } from "@/lib/supabase/server";
import { DEMO_CALL_IDS, DEMO_W1_KEY } from "@/lib/test-mode";

// The VA's training from the VFDA VA Quiz app (vfda-va-quiz.vercel.app), shown on the doctor's dashboard:
// quiz reports and call practice reports under Field training, and the VA's training program (8 sessions
// over 4 weeks) on the Shadow page. The quiz app finds the office by its doctors' emails.
// PDFs (call reports, session sheets) are streamed through this app (quizPdf), never linked directly.
// Env: QUIZ_APP_API_KEY (same value as the quiz app's CARD_BUILDER_API_KEY);
// QUIZ_APP_URL (optional, defaults to the production quiz app).

export type QuizResult = {
  week: number; // 1 or 2
  day: number; // 1-5: quiz number within the week
  title: string;
  best: number; // best score, %
  attempts: number;
  retaken: boolean;
  taken_at: string | null;
  report_pdf: string | null; // 1-hour link to the doctor report PDF of the best attempt
};
export type CallReport = { id: string; sequence: number; first: number; last: number; label: string; created_at: string };
export type ProgramSession = {
  number: number; // 1-8
  week: number; // 1-4
  focus: { title: string; text: string; why: string };
  strength: string;
  status: "scheduled" | "sent" | "done";
  sheet: boolean;
};
export type Program = { status: string; test: boolean; start_sunday: string | null; sessions: ProgramSession[] };
export type QuizVa = { id?: string; name: string; quizzes: QuizResult[]; calls?: CallReport[]; program?: Program | null };

const baseUrl = () => (process.env.QUIZ_APP_URL?.trim() || "https://vfda-va-quiz.vercel.app").replace(/\/$/, "");

export async function getQuizReports(emails: string[]): Promise<QuizVa[]> {
  const key = process.env.QUIZ_APP_API_KEY?.trim();
  const list = emails.map((e) => e.trim()).filter(Boolean);
  if (!key || !list.length) return [];
  try {
    const res = await fetch(`${baseUrl()}/api/card-builder/reports?emails=${encodeURIComponent(list.join(","))}`, {
      headers: { authorization: `Bearer ${key}` },
      // A minute's cache: ticking a box re-renders the dashboard, and shouldn't wait on the quiz app each time.
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      console.error("quiz app reports:", res.status);
      return [];
    }
    const body = (await res.json()) as { vas?: QuizVa[] };
    return (body.vas ?? []).filter((v) => v.quizzes?.length || v.calls?.length || v.program);
  } catch (e) {
    // The dashboard never waits on or breaks because of the quiz app.
    console.error("quiz app reports:", e instanceof Error ? e.message : e);
    return [];
  }
}

export async function clinicDoctorEmails(db: Db, clinicId: string): Promise<string[]> {
  const { data } = await db.from("profiles").select("email").eq("clinic_id", clinicId).eq("role", "doctor");
  return ((data ?? []) as { email: string }[]).map((d) => d.email);
}

// A clinic's VAs from the quiz app. A VFDA test build of a training program shows only on a demo clinic.
// VFDA can hide a VA's quiz results from one office's board (e.g. a VA who left). Stored as a clinic_steps row
// "hide-va:<VA id or name>"; the quiz app itself keeps everything.
export const vaKey = (v: Pick<QuizVa, "id" | "name">) => `hide-va:${v.id ?? v.name}`;
export async function hiddenVas(db: Db, clinicId: string): Promise<Set<string>> {
  const { data } = await db.from("clinic_steps").select("step_key").eq("clinic_id", clinicId).like("step_key", "hide-va:%");
  return new Set((data ?? []).map((r: { step_key: string }) => r.step_key));
}

// Every VA the quiz app has for this office's doctors, hidden ones included (clinic page).
export async function clinicVasAll(db: Db, clinicId: string): Promise<{ key: string; name: string; quizzes: number; hidden: boolean }[]> {
  try {
    const [emails, hidden] = await Promise.all([clinicDoctorEmails(db, clinicId), hiddenVas(db, clinicId)]);
    return (await getQuizReports(emails)).map((v) => ({ key: vaKey(v), name: v.name, quizzes: v.quizzes.length, hidden: hidden.has(vaKey(v)) }));
  } catch {
    return [];
  }
}

export async function clinicQuizzes(db: Db, clinicId: string): Promise<QuizVa[]> {
  try {
    // Training/demo override: a clinic_steps row "demo-quizzes" (set by VFDA in SQL, TEST clinic only) fills
    // in 10 sample quizzes, so field training reads as done and Shadow opens. Doctors can't set it.
    // The test office's Demo VA results: "demo-quizzes-w1" fills week 1 only (to test week 2), with sample reports.
    const [{ data: flags }, emails, hidden] = await Promise.all([
      db.from("clinic_steps").select("step_key").eq("clinic_id", clinicId).in("step_key", ["demo-quizzes", DEMO_W1_KEY]),
      clinicDoctorEmails(db, clinicId),
      hiddenVas(db, clinicId),
    ]);
    const all = !!flags?.some((f) => f.step_key === "demo-quizzes");
    const w1 = !all && !!flags?.some((f) => f.step_key === DEMO_W1_KEY);
    const demo = all || w1;
    const vas = (await getQuizReports(emails)).filter((v) => !hidden.has(vaKey(v))).map((v) => (v.program?.test && !demo ? { ...v, program: null } : v));
    if (!demo) return vas;
    const sample: QuizVa = { ...DEMO_QUIZZES[0], quizzes: DEMO_QUIZZES[0].quizzes.filter((q) => all || q.week === 1), calls: all ? DEMO_QUIZZES[0].calls : [] };
    if (!vas.length) return [sample];
    return vas.map((v, i) => (i === 0 && v.quizzes.length < 10 ? { ...v, quizzes: sample.quizzes, calls: v.calls?.length ? v.calls : sample.calls } : v));
  } catch {
    return [];
  }
}

// A call report or session sheet PDF, for this clinic's doctors only (the quiz app checks the office).
export async function quizPdf(emails: string[], params: { kind: "call"; id: string } | { kind: "session"; va: string; n: number }): Promise<Response> {
  const key = process.env.QUIZ_APP_API_KEY?.trim();
  if (!key || !emails.length) return new Response("Not available.", { status: 404 });
  const q = new URLSearchParams({ emails: emails.join(","), kind: params.kind, ...(params.kind === "call" ? { id: params.id } : { va: params.va, n: String(params.n) }) });
  try {
    const res = await fetch(`${baseUrl()}/api/card-builder/pdf?${q}`, { headers: { authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(60000) });
    if (!res.ok) return new Response("Not found.", { status: 404 });
    return new Response(res.body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": res.headers.get("content-disposition") ?? "inline",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("The quiz app didn't answer. Try again in a minute.", { status: 502 });
  }
}

const DEMO_QUIZZES: QuizVa[] = [
  {
    name: "Demo VA",
    quizzes: [1, 2].flatMap((week) =>
      [1, 2, 3, 4, 5].map((day) => ({
        week,
        day,
        title: `Quiz ${(week - 1) * 5 + day}`,
        best: [100, 90, 100, 80, 100, 90, 100, 85, 100, 95][(week - 1) * 5 + day - 1],
        attempts: week === 1 && day === 4 ? 2 : 1,
        retaken: week === 1 && day === 4,
        taken_at: null,
        // "demo:N": the dashboard links it to this app's sample quiz report PDF (src/lib/demo-pdf.ts).
        report_pdf: `demo:${(week - 1) * 5 + day}`,
      })),
    ),
    calls: DEMO_CALL_IDS.map((id, i) => ({ id, sequence: i + 1, first: i * 10 + 1, last: i * 10 + 10, label: `Calls ${i * 10 + 1}-${i * 10 + 10}`, created_at: new Date(0).toISOString() })),
  },
];

// GET handler body for the dashboard's quiz app PDFs (call reports, session sheets).
// Doctors: their own clinic. VFDA admins: any clinic (from the "view as doctor" URL).
export async function quizPdfResponse(request: Request, clinicId?: string): Promise<Response> {
  const user = await getCurrentUser();
  if (!user?.role) return new Response("Please sign in again.", { status: 401 });
  if (clinicId && user.role !== "vfda_admin") return new Response("Not allowed.", { status: 403 });
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!cid || !UUID.test(cid)) return new Response("Clinic not found.", { status: 404 });
  const p = new URL(request.url).searchParams;
  // The test office's sample reports (Demo VA results).
  const demoN = Number(p.get("n"));
  if (p.get("kind") === "demo-quiz" && Number.isInteger(demoN)) return pdfBytes(await demoQuizPdf(demoN), `Sample quiz report ${demoN}.pdf`);
  const demoCall = DEMO_CALL_IDS.indexOf(p.get("id") ?? "");
  if (p.get("kind") === "call" && demoCall >= 0) return pdfBytes(await demoCallPdf(demoCall + 1), `Sample call report ${demoCall + 1}.pdf`);
  const emails = await clinicDoctorEmails(createAdminClient(), cid);
  if (p.get("kind") === "call" && UUID.test(p.get("id") ?? "")) return quizPdf(emails, { kind: "call", id: p.get("id")! });
  const n = Number(p.get("n"));
  if (p.get("kind") === "session" && UUID.test(p.get("va") ?? "") && Number.isInteger(n)) return quizPdf(emails, { kind: "session", va: p.get("va")!, n });
  return new Response("Not found.", { status: 404 });
}

const pdfBytes = (bytes: Uint8Array, name: string) =>
  new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}"`, "Cache-Control": "private, no-store" } });
