"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

// Dossier C read steps: the doctor confirms they read the card. The dashboard refreshes right away, so the
// counter and the next step update without a reload.
export function ReadTick({ action, label = "I'VE READ IT ✓" }: { action: () => Promise<void>; label?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await action();
          router.refresh();
        })
      }
      className="mt-1 self-start rounded px-3 py-1.5 disabled:opacity-60"
      style={{ background: "#ef4444", color: "#12060a", fontFamily: "var(--font-mono-ops), monospace", fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", border: 0 }}
    >
      {pending ? "SAVING…" : label}
    </button>
  );
}
