import "server-only";
import { noCodes } from "@/lib/no-codes";

// Trello REST API (https://developer.atlassian.com/cloud/trello/rest/).
// TRELLO_API_KEY + TRELLO_TOKEN: a token for a Trello account that is a member
// of every clinic's board (the same one Board Oracle uses works).

import type { CardDraft, Db, LabelColor } from "@/lib/builders";
import { BUILT_CARDS, COPIED_CARDS, getTemplate, templateCard } from "@/lib/card-templates";
import { findList } from "@/lib/trello-lists";

const API = "https://api.trello.com/1";

export const trelloConfigured = () => !!(process.env.TRELLO_API_KEY && process.env.TRELLO_TOKEN);

// Doctors' "Push to Trello" is off until TRELLO_PUSH=on is set in Vercel (then redeploy).
// Until then they download the card as a PDF and mark it done.
// Lab SOPs (repeatable card builders) push to the clinic's Trello board; the 7 operations finish as a PDF.
// The 7 operations and Lab SOPs push to the doctor's board; planners and the handbook finish as PDFs.
// Safehouse debriefs that end with their Trello card (Mission 02 cards 8-18; see src/lib/card-templates.ts).

export const canPushToTrello = (b: { repeatable: boolean; kind: string; slug?: string }) =>
  trelloConfigured() && (b.kind === "card" || b.kind === "extra" || (b.kind === "safehouse" && BUILT_CARDS.has(b.slug ?? "")));
export const trelloPushEnabled = () => trelloConfigured() && (process.env.TRELLO_PUSH ?? "").trim().toLowerCase() === "on";

async function call<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  params: Record<string, string> = {},
  json?: Record<string, unknown>,
): Promise<T> {
  const key = process.env.TRELLO_API_KEY;
  const token = process.env.TRELLO_TOKEN;
  if (!key || !token) throw new Error("Trello isn't set up: TRELLO_API_KEY and TRELLO_TOKEN are needed.");
  const url = new URL(`${API}${path}`);
  // Credentials in the Authorization header, never in the URL.
  const body = new URLSearchParams(params);
  if (method === "GET" || method === "DELETE") body.forEach((v, k) => url.searchParams.set(k, v));
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `OAuth oauth_consumer_key="${key}", oauth_token="${token}"`,
      Accept: "application/json",
      ...(json ? { "Content-Type": "application/json" } : method === "POST" || method === "PUT" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: json ? JSON.stringify(json) : method === "POST" || method === "PUT" ? body : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    const err = new Error(`Trello answered ${res.status}${detail ? `: ${detail}` : ""}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}

// "https://trello.com/b/AbC123xY/va-training" -> "AbC123xY"; a bare id or short link is passed through.
export function boardRef(input: string): string | null {
  const s = input.trim();
  const m = s.match(/trello\.com\/b\/([A-Za-z0-9]+)/);
  if (m) return m[1];
  return /^[A-Za-z0-9]{8,24}$/.test(s) ? s : null;
}

// Who the token belongs to: shown on the admin page so it's clear which Trello
// account must be a member of each clinic's board.
export async function whoAmI(): Promise<{ ok: true; username: string; fullName: string } | { ok: false; error: string }> {
  if (!trelloConfigured()) return { ok: false, error: "TRELLO_API_KEY and TRELLO_TOKEN aren't set." };
  try {
    const me = await call<{ username: string; fullName: string }>("GET", "/members/me", { fields: "username,fullName" });
    return { ok: true, username: me.username, fullName: me.fullName };
  } catch (e) {
    const status = (e as { status?: number }).status;
    return {
      ok: false,
      error:
        status === 401
          ? "Trello rejected the key/token (401). Check TRELLO_API_KEY and TRELLO_TOKEN in Vercel: no spaces, the token belongs to that key, then redeploy."
          : `Trello: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

export async function getBoard(ref: string) {
  return call<{ id: string; name: string; url: string; closed: boolean }>("GET", `/boards/${ref}`, { fields: "name,url,closed" });
}

export async function getLists(boardId: string) {
  return call<{ id: string; name: string }[]>("GET", `/boards/${boardId}/lists`, { filter: "open", fields: "name" });
}

// The office's lists, making sure the builder's default list (e.g. "VFDA Review") exists. Boards set up before
// VFDA's template may not have it; it's added at the end of the board so cards never land in the first list.
export async function getListsWith(boardId: string, want: string) {
  const lists = await getLists(boardId);
  if (!want.trim() || findList(lists, want)) return lists;
  const made = await call<{ id: string; name: string }>("POST", "/lists", { name: want.trim(), idBoard: boardId, pos: "bottom" });
  return [...lists, { id: made.id, name: made.name }];
}

// Creates the card, or updates the one pushed before (same card, checklists
// replaced). Returns the card's id and link.
// VFDA's sign-off checklist, on every card the way the Team Flow 2025 template has it.
const REVIEW = {
  name: "REVIEW AND APPROVAL",
  items: ["@board this card is ready for VFDA review", "@board this is reviewed and completed by the practice owner"],
};

// Creates the card, or updates the one pushed before (same card, checklists
// replaced). Like the template board: a full-size cover in the builder's
// color, no labels. Returns the card's id and link.
export async function pushCard(input: {
  boardId: string;
  listId: string;
  existingCardId: string | null;
  card: CardDraft;
  coverColor: LabelColor;
}): Promise<{ id: string; url: string; updated: boolean; coverIssue: string | null }> {
  const fields = { name: input.card.title, desc: noCodes(input.card.description), idList: input.listId };

  let card: { id: string; url: string } | null = null;
  let updated = false;
  if (input.existingCardId) {
    try {
      const old = await call<{ id: string; idBoard: string; idList: string }>("GET", `/cards/${input.existingCardId}`, { fields: "idBoard,idList" });
      if (old.idBoard === input.boardId) {
        // Moved into a new list (e.g. a Dossier template card going to VFDA Review): bottom of the list, like a new card.
        card = await call("PUT", `/cards/${old.id}`, { ...fields, closed: "false", ...(old.idList !== input.listId ? { pos: "bottom" } : {}) });
        updated = true;
        const lists = await call<{ id: string }[]>("GET", `/cards/${old.id}/checklists`, { fields: "id" });
        for (const l of lists) await call("DELETE", `/checklists/${l.id}`);
      }
    } catch (e) {
      // Deleted in Trello: make a new one.
      if ((e as { status?: number }).status !== 404) throw e;
    }
  }
  const done: { id: string; url: string } = card ?? (await call("POST", "/cards", { ...fields, pos: "bottom" }));

  // The cover is cosmetic: never fail the push over it, but say so if Trello didn't take it.
  // Trello only takes the cover as a JSON body. Try the full-size cover, then the plain one, then check it stuck.
  let coverIssue: string | null = null;
  for (const cover of [{ color: input.coverColor, size: "full", brightness: "light" }, { color: input.coverColor, size: "full" }, { color: input.coverColor }]) {
    try {
      await call("PUT", `/cards/${done.id}`, {}, { cover });
      const got = await call<{ cover?: { color?: string | null } }>("GET", `/cards/${done.id}`, { fields: "cover" });
      if (got.cover?.color === input.coverColor) {
        coverIssue = null;
        break;
      }
      coverIssue = `Trello kept the cover as ${got.cover?.color ?? "none"}`;
    } catch (e) {
      coverIssue = e instanceof Error ? e.message : String(e);
    }
  }
  if (coverIssue) console.error("Trello cover:", coverIssue);

  const lists = input.card.checklists.filter((c) => c.name.trim().toUpperCase() !== REVIEW.name);
  for (const list of [...lists, REVIEW]) {
    const cl = await call<{ id: string }>("POST", "/checklists", { idCard: done.id, name: list.name });
    for (const item of list.items) await call("POST", `/checklists/${cl.id}/checkItems`, { name: noCodes(item), pos: "bottom" });
  }
  return { id: done.id, url: done.url, updated, coverIssue };
}

// An open card on the board with this exact name (so a copied VFDA card isn't added twice).
export async function findCardByName(boardId: string, name: string): Promise<string | null> {
  const cards = await call<{ id: string; name: string }[]>("GET", `/boards/${boardId}/cards`, { filter: "open", fields: "name" });
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return cards.find((c) => norm(c.name) === norm(name))?.id ?? null;
}

// Links to cards on a board by name (one Trello call). Missing names are left out.
export async function findCardUrls(boardId: string, names: string[]): Promise<Map<string, string>> {
  const cards = await call<{ id: string; name: string; shortUrl?: string }[]>("GET", `/boards/${boardId}/cards`, { filter: "open", fields: "name,shortUrl" });
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const out = new Map<string, string>();
  for (const n of names) {
    const c = cards.find((x) => norm(x.name) === norm(n));
    if (c) out.set(n, c.shortUrl ?? `https://trello.com/c/${c.id}`);
  }
  return out;
}

// Puts one of VFDA's cards on the office's board as VFDA wrote it (Mission 02, C-1 to C-3), in the "VFDA Review"
// list. Best effort: the step still counts if Trello isn't linked or answers with an error.
export async function copyTemplateCard(boardId: string, card: CardDraft, color: LabelColor): Promise<string | null> {
  try {
    const lists = await getListsWith(boardId, "VFDA Review");
    const list = findList(lists, "VFDA Review") ?? lists[lists.length - 1];
    if (!list) return null;
    const done = await pushCard({ boardId, listId: list.id, existingCardId: await findCardByName(boardId, card.title), card, coverColor: color });
    return done.url;
  } catch (e) {
    console.error("copyTemplateCard:", e instanceof Error ? e.message : String(e));
    return null;
  }
}

// Dossier C opens: VFDA's CSW, EOD and decision wheel cards go onto the office's board as VFDA wrote them, so the
// doctor reads them there (VFDA's own board is private). Best effort and safe to repeat (no duplicates).
export async function copyDossierCCards(db: Db, clinicId: string): Promise<void> {
  if (!trelloConfigured()) return;
  const { data: clinic } = await db.from("clinics").select("trello_board_id").eq("id", clinicId).maybeSingle();
  if (!clinic?.trello_board_id) return;
  for (const key of COPIED_CARDS) {
    const t = await getTemplate(db, key);
    if (t) await copyTemplateCard(clinic.trello_board_id, templateCard(t), t.cover ?? "blue");
  }
}
