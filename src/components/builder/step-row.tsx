"use client";

// One checklist line on the dashboard (Missions 02 and 03, Shadow). The box turns green the moment it's
// clicked (optimistic); the server saves the tick and the page's counts and bars catch up right after.

import { useOptimistic, useTransition } from "react";
import type { Step } from "@/lib/steps";

const GRN = "#4ade80";
const RED = "#ef4444";
const DIM = "#8b95a5";

export function StepRow({
  step,
  done,
  next,
  open,
  action,
  canUndo = true,
}: {
  step: Step;
  done: boolean;
  next: boolean;
  open: boolean;
  action: () => Promise<void>;
  canUndo?: boolean;
}) {
  const [on, setOn] = useOptimistic(done);
  const [, start] = useTransition();
  const can = (on && canUndo) || (!on && open);
  return (
    <button
      type="button"
      disabled={!can}
      aria-pressed={on}
      onClick={() =>
        start(async () => {
          setOn(!on);
          await action();
        })
      }
      className="flex min-h-[34px] w-full items-center gap-3 text-left disabled:cursor-not-allowed"
      style={{ background: "transparent", border: 0, padding: 0, cursor: can ? "pointer" : "not-allowed" }}
    >
      <span
        aria-hidden="true"
        className="flex h-[18px] w-[18px] shrink-0 items-center justify-center transition-colors duration-150"
        style={{ background: on ? GRN : "transparent", border: `2px solid ${on ? GRN : next ? RED : "#3a4250"}`, boxSizing: "border-box" }}
      />
      <span title={step.real} style={{ fontSize: 15, color: on ? "#aab3c2" : next ? "#ffffff" : can ? "#c3cad6" : DIM, fontWeight: next && !on ? 600 : 400 }}>
        {step.name}
      </span>
    </button>
  );
}
