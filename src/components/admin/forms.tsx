"use client";

import { useActionState, useRef, useState, useTransition, type ReactNode } from "react";
import { Button, buttonClass, Field, Notice, type ButtonVariant } from "@/components/ui";
import type { FormState, Result } from "@/lib/admin-actions";
import { deleteClinic, importPromptDoc } from "@/lib/admin-actions";

// A button that runs one bound server action, with an optional confirm step.
export function ActionButton({
  action,
  children,
  variant = "secondary",
  size = "sm",
  confirm,
  pressed,
  label,
}: {
  action: () => Promise<Result | FormState>;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  confirm?: string;
  pressed?: boolean;
  label?: string;
}) {
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const run = () =>
    start(async () => {
      setAsking(false);
      const r = await action();
      if (!r) return;
      if ("message" in r) setMsg({ ok: r.ok, text: r.message, link: r.link });
      else if (!r.ok) setMsg({ ok: false, text: r.error });
      else setMsg(null);
    });
  return (
    <span className="inline-flex flex-col gap-1">
      {asking ? (
        <span className="inline-flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-danger-soft px-2 py-1 text-sm">
          <span>{confirm}</span>
          <Button size="sm" variant="danger" onClick={run} disabled={pending}>
            Yes
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </span>
      ) : (
        <Button size={size} variant={variant} onClick={() => (confirm ? setAsking(true) : run())} disabled={pending} aria-pressed={pressed} aria-label={label}>
          {pending ? "…" : children}
        </Button>
      )}
      {msg && <LinkMessage {...msg} />}
    </span>
  );
}

function LinkMessage({ ok, text, link }: { ok: boolean; text: string; link?: string }) {
  return (
    <span className={`flex flex-col gap-1 text-sm ${ok ? "text-success" : "text-danger"}`} aria-live="polite">
      <span>{text}</span>
      {link && (
        <span className="flex items-center gap-2">
          <input readOnly value={link} className="min-w-0 flex-1 text-xs" onFocus={(e) => e.currentTarget.select()} aria-label="Sign-in link" />
          <Button size="sm" onClick={() => navigator.clipboard.writeText(link)}>
            Copy
          </Button>
        </span>
      )}
    </span>
  );
}

// A form bound to a server action with useActionState. Children are the fields.
export function ActionForm({
  action,
  submit,
  children,
  className,
  resetOnSuccess,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, run, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const r = await action(prev, form);
    if (r?.ok && resetOnSuccess) ref.current?.reset();
    return r;
  }, null);
  return (
    <form ref={ref} action={run} className={className ?? "flex flex-col gap-4"}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? "Working…" : submit}
        </button>
      </div>
      {state && <LinkMessage ok={state.ok} text={state.message} link={state.link} />}
    </form>
  );
}

export function DeleteClinic({ clinicId, name }: { clinicId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open)
    return (
      <Button variant="danger" onClick={() => setOpen(true)}>
        Delete clinic
      </Button>
    );
  return (
    <Notice tone="danger" title={`Delete ${name}?`}>
      <p>This removes the clinic, every doctor&apos;s login for it and all its interviews. Cards already pushed stay on its Trello board. This can&apos;t be undone.</p>
      <Field label={`Type ${name} to confirm`} htmlFor="confirm-name">
        <input id="confirm-name" value={typed} onChange={(e) => setTyped(e.target.value)} className="w-full" />
      </Field>
      {error && <p className="text-sm font-medium text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button
          variant="danger"
          disabled={pending || typed.trim().toLowerCase() !== name.trim().toLowerCase()}
          onClick={() =>
            start(async () => {
              const r = await deleteClinic(clinicId, typed);
              if (r && !r.ok) setError(r.error);
            })
          }
        >
          {pending ? "Deleting…" : "Delete for good"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </Notice>
  );
}

// "Import .docx from Claude Project": loads the file's text into the prompt box (not saved until Save).
export function ImportPrompt({ targetId, flagId }: { targetId: string; flagId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <label className={buttonClass("secondary", "sm", "cursor-pointer")}>
        {pending ? "Reading…" : "Import .docx from Claude Project"}
        <input
          type="file"
          accept=".docx,.pdf,.txt,.md"
          className="sr-only"
          disabled={pending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const form = new FormData();
            form.set("file", file);
            start(async () => {
              const r = await importPromptDoc(form);
              if (!r.ok) return setMsg({ ok: false, text: r.error });
              const box = document.getElementById(targetId) as HTMLTextAreaElement | null;
              const flag = document.getElementById(flagId) as HTMLInputElement | null;
              if (box) {
                box.value = r.data.text;
                box.focus();
              }
              if (flag) flag.value = "1";
              setMsg({ ok: true, text: `Loaded ${r.data.name} into the system prompt. Review it, then Save.` });
            });
          }}
        />
      </label>
      {msg && <span className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</span>}
    </span>
  );
}
