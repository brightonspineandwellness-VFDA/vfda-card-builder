import "server-only";

// Trello REST API (https://developer.atlassian.com/cloud/trello/rest/).
// TRELLO_API_KEY + TRELLO_TOKEN: a token for a Trello account that is a member
// of every clinic's board (the same one Board Oracle uses works).

import type { CardDraft, LabelColor } from "@/lib/builders";

const API = "https://api.trello.com/1";

export const trelloConfigured = () => !!(process.env.TRELLO_API_KEY && process.env.TRELLO_TOKEN);

async function call<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, params: Record<string, string> = {}): Promise<T> {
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
      ...(method === "POST" || method === "PUT" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: method === "POST" || method === "PUT" ? body : undefined,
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

export async function getBoard(ref: string) {
  return call<{ id: string; name: string; url: string; closed: boolean }>("GET", `/boards/${ref}`, { fields: "name,url,closed" });
}

export async function getLists(boardId: string) {
  return call<{ id: string; name: string }[]>("GET", `/boards/${boardId}/lists`, { filter: "open", fields: "name" });
}

async function labelId(boardId: string, color: LabelColor, name: string): Promise<string> {
  const labels = await call<{ id: string; name: string; color: string | null }[]>("GET", `/boards/${boardId}/labels`, { fields: "name,color", limit: "1000" });
  const same = (a: string) => a.trim().toLowerCase() === name.trim().toLowerCase();
  const found = labels.find((l) => l.color === color && same(l.name)) ?? (name ? null : labels.find((l) => l.color === color));
  if (found) return found.id;
  const made = await call<{ id: string }>("POST", "/labels", { idBoard: boardId, color, name });
  return made.id;
}

// Creates the card, or updates the one pushed before (same card, checklists
// replaced). Returns the card's id and link.
export async function pushCard(input: {
  boardId: string;
  listId: string;
  existingCardId: string | null;
  card: CardDraft;
  labelColor: LabelColor;
  labelName: string;
}): Promise<{ id: string; url: string; updated: boolean }> {
  const idLabel = await labelId(input.boardId, input.labelColor, input.labelName);
  const fields = { name: input.card.title, desc: input.card.description, idList: input.listId };

  let card: { id: string; url: string; idBoard?: string; idLabels?: string[] } | null = null;
  let updated = false;
  if (input.existingCardId) {
    try {
      const old = await call<{ id: string; idBoard: string; idLabels: string[]; closed: boolean }>("GET", `/cards/${input.existingCardId}`, {
        fields: "idBoard,idLabels,closed",
      });
      if (old.idBoard === input.boardId) {
        const labels = [...new Set([...old.idLabels, idLabel])].join(",");
        card = await call("PUT", `/cards/${old.id}`, { ...fields, idLabels: labels, closed: "false" });
        updated = true;
        const lists = await call<{ id: string }[]>("GET", `/cards/${old.id}/checklists`, { fields: "id" });
        for (const l of lists) await call("DELETE", `/checklists/${l.id}`);
      }
    } catch (e) {
      // Deleted in Trello: make a new one.
      if ((e as { status?: number }).status !== 404) throw e;
    }
  }
  const done: { id: string; url: string } = card ?? (await call("POST", "/cards", { ...fields, idLabels: idLabel, pos: "bottom" }));

  for (const list of input.card.checklists) {
    const cl = await call<{ id: string }>("POST", "/checklists", { idCard: done.id, name: list.name });
    for (const item of list.items) await call("POST", `/checklists/${cl.id}/checkItems`, { name: item, pos: "bottom" });
  }
  return { id: done.id, url: done.url, updated };
}
