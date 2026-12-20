"use client";

// Mission 02 proof: answers plus screenshots. Screenshots are shrunk in the browser (longest side 1800 px, JPEG)
// so several fit under the upload limit; the server checks them again.

import { useState, useTransition, type FormEvent } from "react";
import { KeepOpen } from "@/components/builder/keep-open";
import { Button, Field, Notice } from "@/components/ui";
import { submitProofAction } from "@/lib/proof-actions";

type FieldSpec = { key: string; label: string; help?: string; long?: boolean };

const MAX_SIDE = 1800;
const TOTAL_LIMIT = 3_600_000;

async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 700_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export function ProofForm({
  stepKey,
  clinicId,
  fields,
  shots,
  back,
}: {
  stepKey: string;
  clinicId?: string;
  fields: FieldSpec[];
  shots: { min: number; max: number; help: string };
  back: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ status: "submitted" | "rejected"; reasons: string[] } | null>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(null);
    setResult(null);
    start(async () => {
      const picked = form.getAll("shots").filter((x): x is File => x instanceof File && x.size > 0);
      form.delete("shots");
      let total = 0;
      for (const f of picked) {
        const small = await shrink(f);
        total += small.size;
        form.append("shots", small);
      }
      if (total > TOTAL_LIMIT) {
        setError("Those screenshots are too big together. Crop them, or send fewer.");
        return;
      }
      const r = await submitProofAction(stepKey, clinicId, form);
      if (!r.ok) setError(r.error);
      else setResult({ status: r.status, reasons: r.reasons });
    });
  }

  if (result?.status === "submitted")
    return (
      <Notice tone="success" title="Proof submitted">
        <p>VFDA will verify it, usually within one business day. The next step opens as soon as it&apos;s verified.</p>
        <p className="mt-2">
          <a href={back} className="font-medium text-primary underline">
            Back to the dashboard
          </a>
        </p>
      </Notice>
    );

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 rounded-[var(--radius-card)] border border-line bg-surface p-6">
      <KeepOpen active={pending} text="Uploading and checking your proof. This takes about 30 seconds." />
      {result?.status === "rejected" && (
        <Notice tone="danger" title="Not quite: please fix and resubmit" role="alert">
          <ul className="list-disc pl-5">
            {(result.reasons.length ? result.reasons : ["The screenshots don't show what this step needs."]).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </Notice>
      )}
      {fields.map((f) => (
        <Field key={f.key} label={f.label} htmlFor={`f-${f.key}`} helper={f.help}>
          {f.long ? <textarea id={`f-${f.key}`} name={`f:${f.key}`} rows={4} /> : <input id={`f-${f.key}`} name={`f:${f.key}`} type="text" />}
        </Field>
      ))}
      {shots.max > 0 && (
        <Field
          label={shots.min ? `Screenshot${shots.max > 1 ? "s" : ""} (up to ${shots.max})` : `Screenshot${shots.max > 1 ? "s" : ""} (optional, up to ${shots.max})`}
          htmlFor="shots"
          helper={shots.help}
        >
          <input id="shots" name="shots" type="file" accept="image/png,image/jpeg,image/webp" multiple={shots.max > 1} />
        </Field>
      )}
      <p className="text-sm font-semibold text-danger">No patient information and no passwords in any screenshot. Crop them out first.</p>
      {error && (
        <Notice tone="danger" role="alert">
          <p>{error}</p>
        </Notice>
      )}
      <div className="flex flex-col gap-1.5">
        <Button type="submit" variant="hot" disabled={pending} className="self-start">
          {pending ? "Checking your proof…" : "Submit proof"}
        </Button>
        <span className="text-sm text-muted">After you click, keep this page open for about 30 seconds while your proof uploads and is checked.</span>
      </div>
    </form>
  );
}
