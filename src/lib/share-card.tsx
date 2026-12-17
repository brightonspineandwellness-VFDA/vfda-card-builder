import "server-only";

// "Mission cleared" share card for Instagram (1080x1350 PNG), from Dr. Matt's canvas: the office's name, the
// mission it just cleared, the details redacted, and VFDA's call to action. Shows outcomes only, never process.

import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";

const font = (name: string) => readFile(new URL(`../assets/fonts/${name}`, import.meta.url));

const HEADS = ["Framework\nbuilt.", "Safehouse\nsecured.", "Asset\ndeployed."];
const STAMPS = ["MISSION 01 CLEARED", "MISSION 02 CLEARED", "ALL MISSIONS CLEARED"];
const STATUS = ["CLEARED · 2 MISSIONS TO GO", "CLEARED · 1 MISSION TO GO", "FRONT DESK FULLY VIRTUAL"];
const AWAY = ["is two missions away from a fully virtual front desk.", "is one mission away from a fully virtual front desk.", "now runs a fully virtual front desk."];
const NAMES = ["Build the framework", "Build the safehouse", "Recruit your asset"];

export async function shareCardImage(input: { office: string; mission: 1 | 2 | 3; done: number; total: number }) {
  const m = input.mission;
  const [oswald, mono, mono600, inter] = await Promise.all([
    font("oswald-latin-700-normal.woff"),
    font("jetbrains-mono-latin-400-normal.woff"),
    font("jetbrains-mono-latin-600-normal.woff"),
    font("inter-latin-400-normal.woff"),
  ]);
  const MONO = { fontFamily: "Mono", letterSpacing: "0.14em" } as const;
  const redacted = [
    ["OBJECTIVES", 560],
    ["METHOD", 640],
    ["ASSETS", 480],
  ] as const;
  return new ImageResponse(
    (
      <div style={{ width: 1080, height: 1350, display: "flex", flexDirection: "column", background: "#07090c", color: "#e6e9ee", padding: 72, fontFamily: "Inter" }}>
        <div style={{ display: "flex", justifyContent: "space-between", ...MONO, fontSize: 22, color: "#8b95a5" }}>
          <span>VFDA // COVERT OPERATIONS</span>
          <span style={{ color: "#f87171" }}>EYES ONLY</span>
        </div>
        <div style={{ display: "flex", height: 2, background: "#1f2630", marginTop: 28 }} />
        <div style={{ display: "flex", ...MONO, fontSize: 24, color: "#4ade80", marginTop: 52 }}>FIELD REPORT · {input.office.toUpperCase()}</div>
        <div style={{ display: "flex", flexDirection: "column", fontFamily: "Oswald", fontSize: 128, lineHeight: 0.95, marginTop: 20, textTransform: "uppercase" }}>
          {HEADS[m - 1].split("\n").map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 28 }}>
          <div style={{ display: "flex", border: `5px solid ${m === 3 ? "#4ade80" : "#ef4444"}`, color: m === 3 ? "#4ade80" : "#ef4444", padding: "10px 22px", ...MONO, fontFamily: "Mono600", fontSize: 32, transform: "rotate(-4deg)" }}>
            {STAMPS[m - 1]}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 30, lineHeight: 1.4, color: "#c3cad6", marginTop: 30, maxWidth: 880 }}>
          {input.office} {AWAY[m - 1]}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 30 }}>
          {redacted.map(([label, w]) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <span style={{ ...MONO, fontSize: 20, color: "#8b95a5", width: 180 }}>{label}</span>
              <div style={{ display: "flex", width: w, height: 30, background: "#1f2630" }} />
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 4, marginTop: 36 }}>
          {Array.from({ length: input.total }, (_, i) => (
            <div key={i} style={{ display: "flex", flex: 1, height: 22, background: i < input.done ? "#ef4444" : "#1f2630" }} />
          ))}
        </div>
        <div style={{ display: "flex", ...MONO, fontSize: 22, color: "#f87171", marginTop: 16 }}>STATUS · {STATUS[m - 1]}</div>
        <div style={{ display: "flex", gap: 16, marginTop: 32 }}>
          {NAMES.map((name, i) => {
            const done = i < m;
            const next = i === m;
            return (
              <div key={name} style={{ display: "flex", flexDirection: "column", flex: 1, gap: 8, padding: "18px 20px", border: `2px solid ${done ? "#22c55e" : next ? "#ef4444" : "#2a313c"}`, background: "#0e1217" }}>
                <span style={{ ...MONO, fontSize: 16, color: done ? "#4ade80" : next ? "#f87171" : "#8b95a5" }}>
                  MISSION 0{i + 1} · {done ? "CLEARED" : next ? "NEXT" : "SEALED"}
                </span>
                <span style={{ fontFamily: "Oswald", fontSize: 30, textTransform: "uppercase", color: done || next ? "#e6e9ee" : "#8b95a5" }}>{name}</span>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", flex: 1, minHeight: 24 }} />
        <div style={{ display: "flex", justifyContent: "center", border: "2px solid #ef4444", padding: "20px 0", ...MONO, letterSpacing: "0.08em", fontFamily: "Mono600", fontSize: 25, color: "#f87171" }}>
          DM “SAFEHOUSE” TO SEE IF YOUR OFFICE QUALIFIES
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", ...MONO, fontSize: 20, color: "#8b95a5", marginTop: 24 }}>
          <span>VIRTUAL FRONT DESK ACADEMY</span>
          <span>@virtualfrontdeskacademy</span>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      fonts: [
        { name: "Oswald", data: oswald, weight: 700 },
        { name: "Mono", data: mono, weight: 400 },
        { name: "Mono600", data: mono600, weight: 600 },
        { name: "Inter", data: inter, weight: 400 },
      ],
    },
  );
}
