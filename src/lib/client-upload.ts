// Browser side of uploads. Vercel refuses requests over ~4.5 MB before they reach the app, so a big PDF
// (old cards with images) is turned into its text here, in the browser, and the text is sent instead.

export const SAFE_BYTES = 3_500_000;

export async function shrinkForUpload(file: File): Promise<{ ok: true; file: File } | { ok: false; error: string }> {
  if (file.size <= SAFE_BYTES) return { ok: true, file };
  const tooBig = `${file.name} is too big to upload (${(file.size / 1_000_000).toFixed(1)} MB, limit about 3.5 MB).`;
  if (!file.name.toLowerCase().endsWith(".pdf")) return { ok: false, error: `${tooBig} Save it as a PDF or .txt, or split it.` };
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    let text = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      for (const it of content.items) if ("str" in it) text += it.str + (it.hasEOL ? "\n" : " ");
      text += "\n\n";
    }
    text = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (text.length < 50) return { ok: false, error: `${tooBig} It looks like a scan with no readable text. Split it into smaller PDFs.` };
    const out = new File([text], `${file.name.replace(/\.pdf$/i, "")}.txt`, { type: "text/plain" });
    if (out.size > SAFE_BYTES) return { ok: false, error: `${tooBig} Split it into smaller PDFs.` };
    return { ok: true, file: out };
  } catch (e) {
    console.error("shrinkForUpload:", e);
    return { ok: false, error: `${tooBig} We couldn't read it in your browser. Split it into smaller PDFs.` };
  }
}
