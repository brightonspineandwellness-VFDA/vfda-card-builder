// The one theme for the app and the PDF reports: colors, spacing, radius and
// font sizes. The pages get these as CSS variables (themeCss(), injected by
// src/app/layout.tsx and mapped to Tailwind colors in globals.css); the PDFs
// (src/lib/pdf-kit.ts) read the same values. No server-only imports, so the
// PDF code and client components can both use it.
//
// "Training track" look (Option B, approved Dec 2026): warm off-white page,
// white cards, deep ink for text and primary buttons, teal for done, coral
// ("hot") for what's happening now. Every text color passes WCAG AA (4.5:1)
// on the surfaces it's used on.

export const LOGO = {
  path: "/vfda-logo.jpg",
  // Used in emails, which need a full URL to show the image.
  url: "https://vfda-card-builder.vercel.app/vfda-logo.jpg",
  alt: "Virtual Front Desk Academy",
  width: 268,
  height: 108,
} as const;

type Palette = {
  background: string; // page
  surface: string; // cards
  surfaceMuted: string; // table header, quiet panels
  surfaceZebra: string; // every other table row
  foreground: string; // body text
  muted: string; // secondary text (never under 13px)
  border: string;
  borderStrong: string; // inputs
  primary: string; // navy: buttons and links
  primaryHover: string;
  primaryFg: string; // text on a primary button
  primarySoft: string; // selected answer, active row
  accent: string; // teal: progress bar, "Let's try one more"
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  focus: string; // keyboard focus ring
  hot: string; // coral: the current step, Send, "In progress"
  hotSoft: string;
  feature: string; // the "Card taking shape" / "How it works" panel (white text on it)
  featureItem: string; // a captured detail inside that panel
};

export const colors: { light: Palette; dark: Palette } = {
  light: {
    background: "#F6F5F1",
    surface: "#FFFFFF",
    surfaceMuted: "#F1EFE8",
    surfaceZebra: "#FAF9F6",
    foreground: "#141A3A",
    muted: "#4A5170",
    border: "#E6E3DA",
    borderStrong: "#8A8FA6",
    primary: "#141A3A",
    primaryHover: "#2B3366",
    primaryFg: "#FFFFFF",
    primarySoft: "#EEF0FB",
    accent: "#0F766E",
    accentSoft: "#E3F1EE",
    success: "#0F766E",
    successSoft: "#E3F1EE",
    warning: "#8A5A00",
    warningSoft: "#FFF7E8",
    danger: "#B91C1C",
    dangerSoft: "#FDECEC",
    info: "#1E2A6B",
    infoSoft: "#EEF0FB",
    focus: "#4F64E0",
    hot: "#C2410C",
    hotSoft: "#FCE6DE",
    feature: "#141A3A",
    featureItem: "#1F2752",
  },
  dark: {
    background: "#0E1320",
    surface: "#161C2B",
    surfaceMuted: "#1D2536",
    surfaceZebra: "#1A2131",
    foreground: "#E6E9EF",
    muted: "#A6AFBE",
    border: "#2C3548",
    borderStrong: "#465068",
    primary: "#9AA8F5",
    primaryHover: "#B4BEF8",
    primaryFg: "#0E1320",
    primarySoft: "#232C4D",
    accent: "#3CC9B6",
    accentSoft: "#12302D",
    success: "#4ADE80",
    successSoft: "#13301E",
    warning: "#FBBF24",
    warningSoft: "#33270C",
    danger: "#F87171",
    dangerSoft: "#3A1717",
    info: "#7AB0FF",
    infoSoft: "#14264A",
    focus: "#9AA8F5",
    hot: "#FB923C",
    hotSoft: "#3A1E10",
    feature: "#1D2536",
    featureItem: "#232C4D",
  },
};

// The covert ops look (Dr. Matt's canvas): the doctor's dashboard and the interview and card pages
// (SignedInPage tone="dark" adds the "covert" class, which swaps these in). Near-black, red for
// action and the current step, green for done.
export const covert: Palette = {
  background: "#07090C",
  surface: "#0E1217",
  surfaceMuted: "#141A21",
  surfaceZebra: "#0B0E12",
  foreground: "#E6E9EE",
  muted: "#8B95A5",
  border: "#1F2630",
  borderStrong: "#3A4350",
  primary: "#EF4444",
  primaryHover: "#F87171",
  primaryFg: "#12060A",
  primarySoft: "#2A1215",
  accent: "#4ADE80",
  accentSoft: "#102A1A",
  success: "#4ADE80",
  successSoft: "#102A1A",
  warning: "#FBBF24",
  warningSoft: "#2B220C",
  danger: "#F87171",
  dangerSoft: "#3A1717",
  info: "#93C5FD",
  infoSoft: "#13213A",
  focus: "#FCA5A5",
  hot: "#F87171",
  hotSoft: "#2A1215",
  feature: "#0E1217",
  featureItem: "#1A2029",
};

export const font = {
  display: "var(--font-display), var(--font-inter), ui-sans-serif, system-ui, sans-serif",
  family: "var(--font-inter), ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif",
  base: 16, // px
  small: 14,
  min: 13, // secondary text never goes under this
  h1: 24,
  h2: 18,
  h3: 16,
  lineHeight: 1.5,
} as const;

export const radius = { card: 20, control: 12, pill: 999 } as const;
export const space = {
  cardPad: 20,
  cardPadSm: 16,
  gap: 16,
  gapLg: 24,
  cell: 12,
} as const;
export const layout = {
  maxWidth: 1240,
  gutter: 16,
  controlHeight: 44,
} as const;

// Statuses as pill badges: one tone per meaning.
export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "primary" | "accent" | "hot";

const TONE_OF: Record<string, Tone> = {
  approved: "success",
  done: "success",
  certified: "success",
  strong: "success",
  "great work": "success",
  "on track": "success",
  "completed ✓": "success",
  completed: "success",
  practicing: "warning",
  "not started": "neutral",
  live: "success",
  accepted: "success",
  passed: "success",
  open: "info",
  "needs coaching": "warning",
  "building skills": "warning",
  "needs review": "warning",
  pending: "warning",
  draft: "neutral",
  invited: "info",
  training: "primary",
  retake: "accent",
  "at risk": "danger",
  "needs extra support": "danger",
  "let's review together": "info",
  critical: "danger",
  failed: "danger",
  rejected: "danger",
  locked: "neutral",
  "pushed to trello": "success",
  "in progress": "hot",
  "ready to start": "info",
  hidden: "neutral",
  auto: "info",
  manual: "neutral",
};

// The tone of a status label ("Great work", "Building skills", ...); neutral when unknown.
export const toneOf = (label: string): Tone => TONE_OF[label.trim().toLowerCase()] ?? "neutral";

// The CSS variables for the pages: light by default, dark only when the
// device is set to dark.
export function themeCss(): string {
  const vars = (p: Palette) =>
    Object.entries(p)
      .map(([k, v]) => `--${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${v};`)
      .join("");
  const sizes = `--max-content:${layout.maxWidth}px;--radius-card:${radius.card}px;--radius-control:${radius.control}px;--control-h:${layout.controlHeight}px;`;
  return `:root{${vars(colors.light)}${sizes}color-scheme:light;}@media (prefers-color-scheme: dark){:root{${vars(colors.dark)}color-scheme:dark;}}.covert{${vars(covert)}color-scheme:dark;}`;
}

// "#1E2A6B" -> [0.118, 0.165, 0.42], for pdf-lib's rgb().
export function rgb01(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
