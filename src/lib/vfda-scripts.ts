// Dossier B-1 (Secret handshake): VFDA's master phone and text scripts (Google Docs links set in Vercel). They go on
// the office's Phone & Text Scripts card, so the office and its VA always have VFDA's versions next to their own.
export const SCRIPTS_SLUG = "s2-scripts";

export function vfdaScriptLinks(): { label: string; url: string }[] {
  return [
    { label: "VFDA inbound phone script", url: process.env.VFDA_PHONE_SCRIPTS_URL?.trim() ?? "" },
    { label: "VFDA outbound phone script", url: process.env.VFDA_OUTBOUND_SCRIPTS_URL?.trim() ?? "" },
    { label: "VFDA text scripts", url: process.env.VFDA_TEXT_SCRIPTS_URL?.trim() ?? "" },
  ].filter((l) => /^https:\/\//.test(l.url));
}

const HEADING = "## VFDA's master scripts";

// Adds (or refreshes) the links section at the end of the card's description.
export function withScriptLinks(description: string): string {
  const links = vfdaScriptLinks();
  const base = description.split(`\n${HEADING}`)[0].trimEnd();
  if (!links.length) return base;
  return `${base}\n\n${HEADING}\nThe scripts this card is built from. Open them any time for the full wording (Google Docs).\n${links.map((l) => `- [${l.label}](${l.url})`).join("\n")}`;
}
