import Link from "next/link";
import type { ReactNode } from "react";
import { SkeletonCard } from "@/components/ui";
import { LOGO } from "@/lib/theme";

// Each area's home page, for the logo link.
const HOME: Record<string, string> = {
  "VFDA admin": "/admin",
  Doctor: "/doctor",
};

// The logo, kept to its proportions. A JPG with a white background, so it's
// only ever placed on white.
export function Logo({ height = 32, className }: { height?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={LOGO.path}
      alt={LOGO.alt}
      height={height}
      width={Math.round((height * LOGO.width) / LOGO.height)}
      className={className}
      style={{ height, width: "auto" }}
    />
  );
}

// Doctors' top navigation (Option B pills).
const DOCTOR_NAV = [
  { href: "/doctor", label: "My cards" },
  { href: "/doctor/b/sop-architect", label: "Saved SOPs" },
];

// Page frame for signed-in pages: the logo (linking to the area's home) on a
// white pill, the area's navigation as pills, sign out, then the page,
// centered. Keep anything private out of here; it renders before the role
// check streams in.
// tone "dark": the covert ops dashboard, full-bleed on its near-black ground (Dr. Matt's canvas).
export function SignedInPage({ area, children, tone }: { area: string; children: ReactNode; tone?: "dark" }) {
  const dark = tone === "dark";
  const home = HOME[area] ?? "/";
  const nav = area === "Doctor" ? DOCTOR_NAV : [];
  return (
    <div className={`flex flex-1 flex-col ${dark ? "covert" : ""}`} style={dark ? { background: "#07090c", color: "#e6e9ee", minHeight: "100vh" } : undefined}>
      <header className="print:hidden">
        <div className={`mx-auto flex w-full flex-wrap items-center justify-between gap-3 px-4 pt-5 pb-2 sm:px-8 ${dark ? "max-w-[1288px] sm:px-6" : "max-w-[var(--max-content)]"}`}>
          <div className="flex min-w-0 items-center gap-3">
            {/* The logo is a JPG on white, so it sits on a white pill. */}
            <Link href={home} aria-label={`${LOGO.alt}: home`} className="shrink-0 rounded-full bg-white px-3 py-1.5 shadow-[0_0_0_1px_#E6E3DA]">
              <Logo height={28} />
            </Link>
            <span className="hidden truncate font-[family-name:var(--font-display)] text-base font-bold sm:inline">
              {area === "Doctor" ? "Card Builder" : area}
            </span>
          </div>
          <nav aria-label="Main" className="flex flex-wrap items-center gap-2 text-sm">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={`rounded-full px-3.5 py-2 font-semibold no-underline ${dark ? "text-[#e6e9ee] hover:bg-white/10" : "text-foreground hover:bg-surface-muted"}`}>
                {n.label}
              </Link>
            ))}
            <form action="/auth/signout" method="post">
              <button type="submit" className={dark ? "rounded-full border border-[#2a313c] bg-transparent px-3.5 py-2 font-semibold text-[#e6e9ee] hover:border-[#8b95a5]" : "rounded-full border border-line bg-surface px-3.5 py-2 font-semibold text-foreground hover:border-line-strong"}>
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className={`mx-auto flex w-full flex-col gap-7 px-4 py-5 sm:py-6 ${dark ? "max-w-[1288px] sm:px-6" : "max-w-[var(--max-content)] sm:px-8"}`}>{children}</main>
    </div>
  );
}

// The loading state of a page section.
export function Loading() {
  return <SkeletonCard lines={4} />;
}
