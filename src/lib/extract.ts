import "server-only";

// Text from an uploaded file: .docx (mammoth), .pdf (Claude reads it), .txt / .md.
// Only the text is kept; the file itself is not stored.

import mammoth from "mammoth";
import { pdfToText } from "@/lib/ai";

export const MAX_UPLOAD_BYTES = 4 * 1000 * 1000 - 50_000; // under next.config's 4mb limit
export const UPLOAD_ACCEPT = ".docx,.pdf,.txt,.md";

export async function extractText(file: File, maxChars = 200_000): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  if (!file || !file.size) return { ok: false, error: "Choose a file first." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "That file is too big (the limit is about 4 MB). Save it as .docx or .txt, or split it." };
  const name = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());
  let text = "";
  try {
    if (name.endsWith(".docx")) text = (await mammoth.extractRawText({ buffer })).value;
    else if (name.endsWith(".pdf")) text = await pdfToText(buffer.toString("base64"), file.name);
    else if (name.endsWith(".txt") || name.endsWith(".md")) text = buffer.toString("utf8");
    else return { ok: false, error: "Upload a .docx, .pdf, .txt or .md file. (Old .doc files: save as .docx first.)" };
  } catch (e) {
    return { ok: false, error: `Couldn't read that file: ${e instanceof Error ? e.message : String(e)}` };
  }
  text = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) return { ok: false, error: "That file has no text we could read." };
  return { ok: true, text: text.slice(0, maxChars) };
}
