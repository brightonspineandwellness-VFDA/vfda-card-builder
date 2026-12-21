
// VFDA's test offices. Only clinics whose name starts with "TEST Clinic" (e.g. "TEST Clinic", "TEST Clinic – Bot")
// get the admin Test controls (jump to any section, demo VA results), so a real office can never be wiped by accident.
export const isTestClinic = (clinic: { name: string }) => /^test clinic(\b|$)/.test(clinic.name.trim().toLowerCase());

// Demo VA results (sample data on the test office's dashboard, never from the quiz app):
// DEMO_QUIZ_KEY ("demo-quizzes", in steps.ts) = both weeks of quizzes; DEMO_W1_KEY = week 1 only.
export const DEMO_W1_KEY = "demo-quizzes-w1";
// Sample call practice reports use these fixed ids; their PDFs are drawn here, not fetched.
export const DEMO_CALL_IDS = ["00000000-0000-4000-8000-0000000000c1", "00000000-0000-4000-8000-0000000000c2", "00000000-0000-4000-8000-0000000000c3"];
// One Mission 01 operation marked done by the test controls (counts as cleared on the dashboard and for Mission 02).
export const demoOpKey = (slug: string) => `demo-op:${slug}`;
