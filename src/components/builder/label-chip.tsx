import { LABEL_HEX, type LabelColor } from "@/lib/builders";

// The card's Trello label: Trello's color, dark text (passes contrast on every label color).
export function LabelChip({ color, name }: { color: LabelColor; name: string }) {
  return (
    <span
      className="inline-flex shrink-0 items-center rounded px-2 py-0.5 text-xs font-bold tracking-wide text-[#172B4D] uppercase"
      style={{ background: LABEL_HEX[color] ?? LABEL_HEX.green }}
    >
      {name || color}
    </span>
  );
}
