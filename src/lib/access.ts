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

import type { Builder, BuilderVersion, Clinic, Db, Interview } from "@/lib/builders";
import { getClinic, getInterviews, getOverrides, getVersions, listBuilders } from "@/lib/builders";

export type CardStatus = "pushed" | "in_progress" | "open" | "locked";

export type BuilderAccess = {
  builder: Builder;
  version: BuilderVersion | null;
  interview: Interview | null;
  override: "locked" | "open" | null;
  status: CardStatus;
  // For a locked card: what it's waiting on.
  waitingOn: string | null;
};

export function computeAccess(
  clinic: Pick<Clinic, "unlock_mode">,
  builders: Builder[],
  versions: Map<string, BuilderVersion>,
  interviews: Interview[],
  overrides: Map<string, "locked" | "open">,
): BuilderAccess[] {
  const byBuilder = new Map(interviews.map((i) => [i.builder_id, i]));
  return builders.map((builder, n) => {
    const interview = byBuilder.get(builder.id) ?? null;
    const override = overrides.get(builder.id) ?? null;
    const prev = n > 0 ? builders[n - 1] : null;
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
    return { builder, version: versions.get(builder.current_version_id ?? "") ?? null, interview, override, status, waitingOn };
  });
}

export async function loadClinicAccess(db: Db, clinicId: string) {
  const clinic = await getClinic(db, clinicId);
  if (!clinic) return null;
  const [builders, interviews, overrides] = await Promise.all([
    listBuilders(db, { activeOnly: true }),
    getInterviews(db, clinicId),
    getOverrides(db, clinicId),
  ]);
  const versions = await getVersions(db, builders.map((b) => b.id));
  return { clinic, access: computeAccess(clinic, builders, versions, interviews, overrides) };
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
