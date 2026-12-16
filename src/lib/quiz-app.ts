import "server-only";
import type { Db } from "@/lib/builders";

// Quiz results from the VFDA VA Quiz app (vfda-va-quiz.vercel.app), shown on the doctor's
// dashboard under Field training. The quiz app finds the office by its doctors' emails.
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
export type QuizVa = { name: string; quizzes: QuizResult[] };

export async function getQuizReports(emails: string[]): Promise<QuizVa[]> {
  const key = process.env.QUIZ_APP_API_KEY?.trim();
  const list = emails.map((e) => e.trim()).filter(Boolean);
  if (!key || !list.length) return [];
  const base = (process.env.QUIZ_APP_URL?.trim() || "https://vfda-va-quiz.vercel.app").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/card-builder/reports?emails=${encodeURIComponent(list.join(","))}`, {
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
    return (body.vas ?? []).filter((v) => v.quizzes?.length);
  } catch (e) {
    // The dashboard never waits on or breaks because of the quiz app.
    console.error("quiz app reports:", e instanceof Error ? e.message : e);
    return [];
  }
}

// A clinic's VA quizzes: the quiz app finds the office by its doctors' emails.
export async function clinicQuizzes(db: Db, clinicId: string): Promise<QuizVa[]> {
  try {
    // Training/demo override: a clinic_steps row "demo-quizzes" (set by VFDA in SQL) shows 10 sample quizzes,
    // so field training reads as done and Shadow opens. Doctors can't set it.
    const { data: demo } = await db.from("clinic_steps").select("step_key").eq("clinic_id", clinicId).eq("step_key", "demo-quizzes").maybeSingle();
    if (demo) return DEMO_QUIZZES;
    const { data } = await db.from("profiles").select("email").eq("clinic_id", clinicId).eq("role", "doctor");
    return await getQuizReports(((data ?? []) as { email: string }[]).map((d) => d.email));
  } catch {
    return [];
  }
}

const DEMO_QUIZZES: QuizVa[] = [
  {
    name: "Demo VA",
    quizzes: [1, 2].flatMap((week) =>
      [1, 2, 3, 4, 5].map((day) => ({
        week,
        day,
        title: `Demo quiz ${week}.${day} (${week === 1 ? "EHR and Trello" : "Phone and text"})`,
        best: 100,
        attempts: 1,
        retaken: false,
        taken_at: null,
        report_pdf: null,
      })),
    ),
  },
];
