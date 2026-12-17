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

// Post to VFDA's Slack channel. Never throws; returns what happened (shown on the admin test button).
export async function postToSlack(text: string): Promise<string> {
  const url = process.env.SLACK_WEBHOOK_URL?.trim();
  if (!url) return "Not sent: SLACK_WEBHOOK_URL is not set in Vercel.";
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return "Sent to the Slack channel set in SLACK_WEBHOOK_URL.";
    const why = (await res.text().catch(() => "")).slice(0, 80);
    console.error("Slack post failed:", res.status, why);
    return `Not sent: Slack refused the webhook (${res.status}${why ? `: ${why}` : ""}). The webhook may be deleted or mistyped.`;
  } catch (e) {
    console.error("Slack post failed:", e instanceof Error ? e.message : e);
    return "Not sent: couldn't reach Slack.";
  }
}

// Private Slack messages to VFDA's people (clearance requests, inactive offices).
// SLACK_BOT_TOKEN: a Slack app bot token (xoxb-...) with chat:write, im:write and users:read.email.
// SLACK_ALERT_USERS: who gets them, comma-separated Slack member IDs (U...) or their Slack emails.
// Until both are set, the message goes to VFDA's channel (SLACK_WEBHOOK_URL) instead. Never throws.
export async function dmVfda(text: string): Promise<string> {
  const token = process.env.SLACK_BOT_TOKEN?.trim();
  const who = (process.env.SLACK_ALERT_USERS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!token || !who.length) return postToSlack(text);
  const call = async (method: string, body: Record<string, string>) => {
    const res = await fetch(`https://slack.com/api/${method}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json()) as { ok: boolean; error?: string; user?: { id: string }; channel?: { id: string } };
    if (!json.ok) throw new Error(`${method}: ${json.error}`);
    return json;
  };
  let sent = 0;
  for (const w of who) {
    try {
      const id = w.includes("@") ? (await call("users.lookupByEmail", { email: w })).user!.id : w;
      const channel = (await call("conversations.open", { users: id })).channel!.id;
      await call("chat.postMessage", { channel, text });
      sent++;
    } catch (e) {
      console.error("Slack DM failed:", e instanceof Error ? e.message : e);
    }
  }
  if (!sent) return `Private messages failed, so: ${await postToSlack(text)}`;
  return `Sent privately to ${sent} of ${who.length} people.`;
}
