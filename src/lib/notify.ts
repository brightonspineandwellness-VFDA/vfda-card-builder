import "server-only";

// Email (Resend) for sign-in links, and VFDA's Slack channel for pushed cards.

export function appUrl() {
  const url =
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  return url.replace(/\/+$/, "");
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const emailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

// Returns null when sent, or what went wrong.
export async function sendEmail(to: string, subject: string, html: string, text: string, idempotencyKey: string): Promise<string | null> {
  if (!emailConfigured()) return "email isn't set up (RESEND_API_KEY and EMAIL_FROM)";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [to],
          subject,
          html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1F2937">${html}</div>`,
          text,
          ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return null;
      if (attempt === 1) return `Resend answered ${res.status}`;
    } catch (e) {
      if (attempt === 1) return e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return "couldn't send";
}

// Fire-and-forget post to VFDA's Slack channel. Never throws.
export async function postToSlack(text: string) {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    console.error("Slack post failed:", e instanceof Error ? e.message : e);
  }
}
