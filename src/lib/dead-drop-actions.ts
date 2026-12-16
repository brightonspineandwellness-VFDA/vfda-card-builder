"use server";

// The Dead Drop on the dashboard: upload files (text extracted, file not kept), or remove one.

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { DEAD_DROP_FILE_CHARS, DEAD_DROP_MAX_FILES, loadDeadDrop } from "@/lib/dead-drop";
import { extractText } from "@/lib/extract";
import { createAdminClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PER_UPLOAD = 5; // PDFs are read by Claude, so keep each upload short

export type DeadDropState = { error?: string; added?: string[]; at?: number };

async function who(clinicId: string | undefined, base: string) {
  const user = await getCurrentUser();
  if (!user?.role) return null;
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) return null;
  if (base !== "/doctor" && base !== `/admin/clinics/${cid}/doctor-view`) return null;
  return { user, cid };
}

export async function uploadDeadDropAction(clinicId: string | undefined, base: string, _prev: DeadDropState, form: FormData): Promise<DeadDropState> {
  const w = await who(clinicId, base);
  if (!w) return { error: "Please sign in again." };
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "Choose at least one file." };
  if (files.length > PER_UPLOAD) return { error: `Up to ${PER_UPLOAD} files at a time, please.` };
  const db = createAdminClient();
  const have = (await loadDeadDrop(db, w.cid)).length;
  if (have + files.length > DEAD_DROP_MAX_FILES) return { error: `The Dead Drop holds up to ${DEAD_DROP_MAX_FILES} files. Remove some first.` };

  const added: string[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const got = await extractText(file, DEAD_DROP_FILE_CHARS);
    if (!got.ok) {
      problems.push(`${file.name}: ${got.error}`);
      continue;
    }
    const { error } = await db.from("clinic_documents").insert({ clinic_id: w.cid, name: file.name.slice(0, 200), text: got.text, uploaded_by: w.user.id });
    if (error) problems.push(`${file.name}: couldn't be saved (${error.message})`);
    else added.push(file.name);
  }
  revalidatePath(base);
  return { added, error: problems.length ? problems.join(" ") : undefined, at: Date.now() };
}

export async function removeDeadDropAction(docId: string, clinicId: string | undefined, base: string) {
  const w = await who(clinicId, base);
  if (!w || !UUID.test(docId)) return;
  const { error } = await createAdminClient().from("clinic_documents").delete().eq("id", docId).eq("clinic_id", w.cid);
  if (error) console.error("remove dead drop file:", error.message);
  revalidatePath(base);
}
