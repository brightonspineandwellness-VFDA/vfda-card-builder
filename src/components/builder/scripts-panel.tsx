"use client";

// Secret handshake (Dossier B-1) sidebar: download VFDA's scripts, or upload the office's own. Uploads go to the
// office's Dead Drop, which the debrief reads on every message, so the card is built from their scripts and then
// pushed to Trello like any other card.

import { useActionState, useRef, useState } from "react";
import { buttonClass } from "@/components/ui";
import { SAFE_BYTES, shrinkForUpload } from "@/lib/client-upload";
import { uploadDeadDropAction, type DeadDropState } from "@/lib/dead-drop-actions";

export function ScriptsPanel({ clinicId, base, phoneUrl, outboundUrl, textUrl, uploaded }: { clinicId?: string; base: string; phoneUrl?: string; outboundUrl?: string; textUrl?: string; uploaded: number }) {
  const [state, upload, pending] = useActionState<DeadDropState, FormData>(uploadDeadDropAction.bind(null, clinicId, base), {});
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);

  const send = async () => {
    setLocalError(null);
    const el = input.current;
    if (!el?.files?.length) return;
    setPreparing(true);
    try {
      const dt = new DataTransfer();
      for (const f of Array.from(el.files)) {
        const r = await shrinkForUpload(f);
        if (!r.ok) {
          setLocalError(r.error);
          el.value = "";
          return;
        }
        dt.items.add(r.file);
      }
      if (Array.from(dt.files).reduce((n, f) => n + f.size, 0) > SAFE_BYTES) {
        setLocalError("Those files are too big to send together. Send them one at a time.");
        el.value = "";
        return;
      }
      el.files = dt.files;
      form.current?.requestSubmit();
    } finally {
      setPreparing(false);
    }
  };

  const busy = pending || preparing;
  return (
    <section className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <span className="text-sm font-semibold">Your scripts</span>
      {(phoneUrl || outboundUrl || textUrl) && (
        <>
          <span className="text-[0.8125rem] leading-relaxed text-muted">Your choice: use VFDA&apos;s proven scripts, or upload your office&apos;s own. VFDA&apos;s are linked here and on your Phone &amp; Text Scripts card in Trello (Google Docs: File → Download to keep a copy).</span>
          {phoneUrl && (
            <a href={phoneUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "w-full")}>
              VFDA inbound phone script ↗
            </a>
          )}
          {outboundUrl && (
            <a href={outboundUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "w-full")}>
              VFDA outbound phone script ↗
            </a>
          )}
          {textUrl && (
            <a href={textUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "w-full")}>
              VFDA text scripts ↗
            </a>
          )}
        </>
      )}
      <span className="text-[0.8125rem] leading-relaxed text-muted">
        Using your own? Upload them (PDF, Word or text) and I&apos;ll fill any gaps from VFDA&apos;s. Using ours? No upload needed: just tell me in the chat.
      </span>
      <form ref={form} action={upload}>
        <input
          ref={input}
          type="file"
          name="files"
          multiple
          accept=".pdf,.docx,.txt,.md"
          className="sr-only"
          id="scripts-upload"
          onChange={send}
          disabled={busy}
        />
        <label htmlFor="scripts-upload" className={buttonClass("primary", "md", "w-full cursor-pointer")} aria-disabled={busy}>
          {busy ? "Uploading…" : "Upload our scripts"}
        </label>
      </form>
      {(localError || state.error) && <span className="text-[0.8125rem] text-danger">{localError ?? state.error}</span>}
      {!!state.added?.length && (
        <span className="text-[0.8125rem] text-success">
          Uploaded {state.added.join(", ")}. Now tell me in the chat: &quot;I uploaded our scripts.&quot;
        </span>
      )}
      {uploaded > 0 && !state.added?.length && (
        <span className="text-[0.8125rem] text-muted">
          {uploaded} file{uploaded === 1 ? "" : "s"} in your Dead Drop already. I read them.
        </span>
      )}
      <span className="text-[0.75rem] text-muted">No patient information in any file.</span>
    </section>
  );
}
