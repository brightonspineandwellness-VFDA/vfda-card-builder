import "server-only";

// Shadow's drills for one office: the base 30-day drills (src/lib/steps.ts), rewritten by Claude to aim at
// what this VA's training program in the quiz app says to tighten and build on. Written once per program
// and kept in shadow_paths (supabase/add-shadow-paths.sql); rewritten if the program changes. Until the VA
// has a program, or if writing fails, the base drills are used.

import { createHash } from "node:crypto";
import { writeShadowDrills } from "@/lib/ai";
import type { Db } from "@/lib/builders";
import type { Program } from "@/lib/quiz-app";
import { BASE_DRILLS, SHADOW, type Drill } from "@/lib/steps";

export type ShadowDrills = { drills: Drill[]; tailored: boolean };

const keyOf = (vaId: string, p: Program) =>
  createHash("sha256")
    .update(JSON.stringify([vaId, p.sessions.map((s) => [s.number, s.week, s.focus.title, s.focus.text, s.strength])]))
    .digest("hex")
    .slice(0, 24);

export async function shadowDrills(db: Db, clinicId: string, clinicName: string, va: { id?: string; program?: Program | null } | undefined): Promise<ShadowDrills> {
  const base = { drills: BASE_DRILLS, tailored: false };
  if (!va?.id || !va.program?.sessions.length) return base;
  const key = keyOf(va.id, va.program);
  const saved = await db.from("shadow_paths").select("program_key, drills").eq("clinic_id", clinicId).maybeSingle();
  if (saved.error) return base; // table not created yet
  const row = saved.data as { program_key: string; drills: Drill[] } | null;
  if (row?.program_key === key && row.drills?.length === BASE_DRILLS.length) return { drills: row.drills, tailored: true };
  try {
    const drills = await writeShadowDrills({
      clinicName,
      weeks: SHADOW.map((w) => ({ name: w.name, count: w.steps.length })),
      base: BASE_DRILLS,
      sessions: va.program.sessions,
    });
    if (drills.length !== BASE_DRILLS.length) return base;
    await db.from("shadow_paths").upsert({ clinic_id: clinicId, program_key: key, drills, created_at: new Date().toISOString() });
    return { drills, tailored: true };
  } catch (e) {
    console.error("shadow drills:", e instanceof Error ? e.message : e);
    return base;
  }
}
