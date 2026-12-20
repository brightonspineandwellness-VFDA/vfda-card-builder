"use client";

// Secret handshake (Dossier B-1) sidebar: download VFDA's scripts, or upload the office's own. Uploads go to the
// office's Dead Drop, which the debrief reads on every message, so the card is built from their scripts and then
// pushed to Trello like any other card.

import { useActionState, useRef, useState } from "react";
import { buttonClass } from "@/components/ui";
import { SAFE_BYTES, shrinkForUpload } from "@/lib/client-upload";
import { uploadDeadDropAction, type DeadDropState } from "@/lib/dead-drop-actions";

export function ScriptsPanel({ clinicId, base, scriptsUrl, uploaded }: { clinicId?: string; base: string; scriptsUrl?: string; uploaded: number }) {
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
      {scriptsUrl && (
        <>
          <span className="text-[0.8125rem] leading-relaxed text-muted">Start from VFDA&apos;s proven phone and text scripts.</span>
          <a href={scriptsUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "w-full")}>
            Download VFDA&apos;s scripts ↓
          </a>
        </>
      )}
      <span className="text-[0.8125rem] leading-relaxed text-muted">
        Already have your own office&apos;s scripts? Upload them (PDF, Word or text). I&apos;ll use them, fill any gaps from VFDA&apos;s, and build your Trello card.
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
