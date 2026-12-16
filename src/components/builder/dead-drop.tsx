"use client";

// The Dead Drop on the dashboard: upload existing documents once; every debrief reads them first.

import { useActionState, useRef, useState } from "react";
import { removeDeadDropAction, uploadDeadDropAction, type DeadDropState } from "@/lib/dead-drop-actions";

const MONO = { fontFamily: "var(--font-mono-ops), monospace" } as const;
const OSW = { fontFamily: "var(--font-oswald), sans-serif", textTransform: "uppercase" } as const;
const DIM = "#8b95a5";

export function DeadDrop({ files, clinicId, base }: { files: { id: string; name: string; created_at: string }[]; clinicId?: string; base: string }) {
  const [state, upload, pending] = useActionState<DeadDropState, FormData>(uploadDeadDropAction.bind(null, clinicId, base), {});
  const [picked, setPicked] = useState<{ names: string[]; at: number }>({ names: [], at: 0 });
  const setChosen = (names: string[]) => setPicked({ names, at: Date.now() });
  // Once sent, the drop zone empties again.
  const [sentAt, setSentAt] = useState(0);
  const chosen = picked.at > sentAt ? picked.names : [];
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  // Picking or dropping files sends them straight away (no second button).
  const send = () => setTimeout(() => form.current?.requestSubmit(), 0);
  const [over, setOver] = useState(false);

  return (
    <section aria-labelledby="dead-drop" className="mt-6 flex flex-wrap items-stretch gap-6 rounded-md border p-7" style={{ background: "#0e1217", borderColor: "#1f2630" }}>
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3" style={{ ...MONO, fontSize: 12, letterSpacing: "0.16em", color: DIM }}>
          <span style={{ color: "#f87171" }}>OPTIONAL · BEFORE YOU START</span>
          <span>FILES ON RECORD: {files.length}</span>
        </div>
        <h2 id="dead-drop" style={{ ...OSW, fontWeight: 700, fontSize: 40, lineHeight: 1.05, color: "#e6e9ee" }}>
          The Dead Drop
        </h2>
        <p className="max-w-[560px]" style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: "#c3cad6" }}>
          Already have SOPs, scripts, checklists or notes? Leave them here once. Every debrief reads your intel first, then only asks what is missing.
        </p>
        <p className="max-w-[560px]" style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: DIM }}>
          Nothing written down yet? No problem. The debriefs build it with you from scratch.
        </p>
        {files.length > 0 && (
          <ul className="mt-2 flex flex-col gap-2">
            {files.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 rounded px-3 py-2" style={{ background: "#141a21", border: "1px solid #1f2630" }}>
                <span className="min-w-0 truncate" style={{ fontSize: 14, color: "#c3cad6" }}>
                  {f.name}
                </span>
                <form action={removeDeadDropAction.bind(null, f.id, clinicId, base)}>
                  <button
                    type="submit"
                    className="cursor-pointer hover:underline"
                    aria-label={`Remove ${f.name}`}
                    style={{ ...MONO, fontSize: 12, color: "#f87171", background: "transparent", border: 0, minHeight: 32 }}
                  >
                    REMOVE
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form
        ref={form}
        action={upload}
        onSubmit={() => setSentAt(picked.at)}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (input.current && e.dataTransfer.files.length) {
            input.current.files = e.dataTransfer.files;
            setChosen(Array.from(e.dataTransfer.files).map((f) => f.name));
            send();
          }
        }}
        className="flex min-w-0 flex-[1_1_340px] flex-col items-center justify-center gap-3.5 rounded-md p-7 text-center"
        style={{ border: `2px dashed ${over ? "#f87171" : "#3a4350"}` }}
      >
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
        </svg>
        <div style={{ ...MONO, fontWeight: 600, fontSize: 14, letterSpacing: "0.1em", color: "#e6e9ee" }}>{pending && chosen.length ? `SENDING ${chosen.length} FILE${chosen.length === 1 ? "" : "S"}` : "DROP FILES HERE"}</div>
        <div style={{ fontSize: 14, color: DIM }}>{pending && chosen.length ? chosen.join(", ") : "PDF, Word (.docx) or plain text · up to 5 at a time"}</div>
        <div style={{ ...MONO, fontSize: 12, letterSpacing: "0.08em", color: "#fbbf24" }}>NO PATIENT INFO · PROCEDURES AND TEMPLATES ONLY</div>
        <input
          ref={input}
          id="dead-drop-files"
          name="files"
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md"
          className="sr-only"
          onChange={(e) => {
            setChosen(Array.from(e.target.files ?? []).map((f) => f.name));
            if (e.target.files?.length) send();
          }}
        />
        <div className="flex flex-wrap justify-center gap-2.5">
          {pending ? (
            <span className="flex h-11 items-center rounded px-5" style={{ background: "#ef4444", color: "#12060a", ...MONO, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em", opacity: 0.7 }}>
              READING YOUR FILES…
            </span>
          ) : (
            <label
              htmlFor="dead-drop-files"
              className="flex h-11 cursor-pointer items-center rounded px-5"
              style={{ background: "#ef4444", color: "#12060a", ...MONO, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em" }}
            >
              BROWSE FILES
            </label>
          )}
          <a
            href="#mission-01"
            className="flex h-11 items-center rounded px-5 no-underline"
            style={{ border: "1px solid #3a4350", color: "#c3cad6", ...MONO, fontSize: 13, fontWeight: 500, letterSpacing: "0.08em" }}
          >
            SKIP FOR NOW
          </a>
        </div>
        <div role="status" aria-live="polite" style={{ fontSize: 13 }}>
          {state.added?.length ? <span style={{ color: "#4ade80" }}>Added: {state.added.join(", ")}. </span> : null}
          {state.error ? <span style={{ color: "#f87171" }}>{state.error}</span> : null}
        </div>
      </form>
    </section>
  );
}
