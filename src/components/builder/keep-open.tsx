"use client";

// While something slow is running (building a card or setup PDF, the completeness check, pushing to Trello,
// checking proof), tell the doctor plainly to keep the page open, and ask the browser to warn them if they
// try to leave or close the tab.

import { useEffect } from "react";

export function KeepOpen({ active, text }: { active: boolean; text: string }) {
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  if (!active) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-4 z-50 mx-auto flex w-[min(92vw,560px)] items-start gap-3 rounded-[var(--radius-card)] border-2 border-warning bg-surface px-5 py-4 shadow-lg"
    >
      <span aria-hidden="true" className="mt-1 inline-block h-3 w-3 shrink-0 animate-pulse rounded-full bg-warning" />
      <span className="text-[0.9375rem] leading-snug">
        <strong>Keep this page open.</strong> {text} Closing the tab or going back now can stop it before it finishes.
      </span>
    </div>
  );
}
