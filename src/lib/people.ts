import "server-only";

// Doctor logins: invite (sign-in link by email), resend, remove.

import type { Db } from "@/lib/builders";
import { appUrl, emailConfigured, escapeHtml, sendEmail } from "@/lib/notify";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type DoctorRow = { id: string; full_name: string; email: string; lastSignIn: string | null };

export async function loadDoctors(db: Db, clinicId: string): Promise<DoctorRow[]> {
  const { data, error } = await db.from("profiles").select("id, full_name, email").eq("clinic_id", clinicId).eq("role", "doctor").order("created_at");
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { id: string; full_name: string; email: string }[];
  const logins = await Promise.all(rows.map((d) => db.auth.admin.getUserById(d.id)));
  return rows.map((d, i) => ({ ...d, lastSignIn: logins[i].data.user?.last_sign_in_at ?? null }));
}

async function signInLink(db: Db, email: string, type: "invite" | "magiclink", name: string, origin: string | null) {
  const base = (origin || appUrl()).replace(/\/+$/, "");
  const { data, error } =
    type === "invite"
      ? await db.auth.admin.generateLink({ type, email, options: { data: { full_name: name }, redirectTo: `${base}/auth/callback` } })
      : await db.auth.admin.generateLink({ type, email, options: { redirectTo: `${base}/auth/callback` } });
  if (error || !data.user || !data.properties?.hashed_token) return { error: error?.message ?? "no link returned" };
  const params = new URLSearchParams({ token_hash: data.properties.hashed_token, type: data.properties.verification_type || type });
  return { userId: data.user.id, url: `${base}/auth/callback?${params}` };
}

async function emailLink(to: string, name: string, clinic: string, url: string, userId: string) {
  const login = `${appUrl()}/login`;
  const subject = `Build your VA's training cards – ${clinic}`;
  const text = [
    `Hi ${name},`,
    "",
    `VFDA has set up the Card Builder for ${clinic}. It interviews you, one card at a time, and puts each finished card on your Trello board.`,
    "",
    `Sign in: ${url}`,
    "",
    `The link works once and expires soon. If it has expired, go to ${login} and enter this email address to get a new one.`,
  ].join("\n");
  const html = `<p>Hi ${escapeHtml(name)},</p>
<p>VFDA has set up the Card Builder for <strong>${escapeHtml(clinic)}</strong>. It interviews you, one card at a time, and puts each finished card on your Trello board.</p>
<p><a href="${escapeHtml(url)}">Sign in</a></p>
<p style="color:#666">The link works once and expires soon. If it has expired, go to <a href="${escapeHtml(login)}">${escapeHtml(login)}</a> and enter this email address to get a new one.</p>`;
  return sendEmail(to, subject, html, text, `cb-invite:${userId}:${Date.now()}`);
}

export type InviteResult = { ok: boolean; message: string; link?: string };

// Creates the login (or reuses one with no role) as a doctor of this clinic and sends the sign-in link.
// Without email set up, the link comes back for VFDA to send by hand.
export async function inviteDoctor(db: Db, input: { clinicId: string; clinicName: string; name: string; email: string; origin: string | null }): Promise<InviteResult> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || name.length > 200) return { ok: false, message: "Enter the doctor's name." };
  if (!EMAIL.test(email) || email.length > 320) return { ok: false, message: "Enter a valid email address." };

  const { data: existing } = await db.from("profiles").select("id, role, clinic_id").ilike("email", email.replace(/[\\%_]/g, "\\$&")).maybeSingle();
  if (existing?.role) {
    const where = existing.clinic_id === input.clinicId ? " at this clinic" : "";
    return { ok: false, message: `${email} already has access as ${existing.role === "vfda_admin" ? "VFDA admin" : "a doctor"}${where}.` };
  }
  const link = await signInLink(db, email, existing ? "magiclink" : "invite", name, input.origin);
  if ("error" in link) return { ok: false, message: `Couldn't create the login: ${link.error}` };
  const { error } = await db
    .from("profiles")
    .upsert({ id: link.userId, email, full_name: name, role: "doctor", clinic_id: input.clinicId, deactivated_at: null }, { onConflict: "id" });
  if (error) return { ok: false, message: "The login was created, but giving doctor access failed. Try again." };

  if (!emailConfigured()) return { ok: true, message: `${name} added. Email isn't set up, so send them this sign-in link yourself:`, link: link.url };
  const sendError = await emailLink(email, name, input.clinicName, link.url, link.userId);
  return sendError
    ? { ok: true, message: `${name} added, but the email didn't go out (${sendError}). Send them this link yourself:`, link: link.url }
    : { ok: true, message: `${name} added. Sign-in link sent to ${email}.` };
}

export async function resendLink(db: Db, clinicId: string, clinicName: string, doctorId: string, origin: string | null): Promise<InviteResult> {
  const { data: d } = await db.from("profiles").select("id, email, full_name").eq("id", doctorId).eq("clinic_id", clinicId).eq("role", "doctor").maybeSingle();
  if (!d) return { ok: false, message: "Doctor not found." };
  const link = await signInLink(db, d.email, "magiclink", d.full_name, origin);
  if ("error" in link) return { ok: false, message: `Couldn't create the link: ${link.error}` };
  if (!emailConfigured()) return { ok: true, message: "Email isn't set up. Send this sign-in link yourself:", link: link.url };
  const err = await emailLink(d.email, d.full_name || d.email, clinicName, link.url, d.id);
  return err ? { ok: true, message: `The email didn't go out (${err}). Send this link yourself:`, link: link.url } : { ok: true, message: `Sign-in link sent to ${d.email}.` };
}

// Deletes the doctor's login entirely (their profile goes with it).
export async function removeDoctor(db: Db, clinicId: string, doctorId: string): Promise<string | null> {
  const { data: d } = await db.from("profiles").select("id").eq("id", doctorId).eq("clinic_id", clinicId).eq("role", "doctor").maybeSingle();
  if (!d) return "Doctor not found.";
  const { error } = await db.auth.admin.deleteUser(doctorId);
  return error ? `Couldn't remove the login: ${error.message}` : null;
}

// Public login form: anyone with access (doctor or VFDA admin) gets a sign-in link by email.
// Server-side so invited doctors who never clicked their invite can still sign in
// (the browser's signInWithOtp treats them as a signup, which this project blocks).
// The answer never says whether an email has access.
export async function requestSignInLink(db: Db, rawEmail: string, origin: string | null): Promise<{ ok: boolean; message: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 320) return { ok: false, message: "Enter a valid email address." };
  const sent = { ok: true, message: `If ${email} has access, a sign-in link is on its way. Check your inbox and junk folder.` };

  const { data: p } = await db
    .from("profiles")
    .select("id, email, full_name, role, deactivated_at")
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
    .maybeSingle();
  if (!p?.role || p.deactivated_at) return sent;

  // A new link replaces the last one, so don't let repeat clicks kill a link that's still in the inbox.
  const { data: u } = await db.auth.admin.getUserById(p.id);
  const last = Math.max(
    ...[u.user?.recovery_sent_at, u.user?.confirmation_sent_at, u.user?.email_change_sent_at].map((t) => (t ? Date.parse(t) : 0)),
  );
  if (Date.now() - last < 60_000) return sent;

  const link = await signInLink(db, p.email, "magiclink", p.full_name || "", origin);
  if ("error" in link) return { ok: false, message: "We couldn't create a sign-in link. Try again in a minute, or text VFDA." };
  if (!emailConfigured()) return { ok: false, message: "Sign-in email isn't available right now. Text VFDA for a link." };

  const name = p.full_name || "there";
  const text = [`Hi ${name},`, "", `Sign in to the VFDA Card Builder: ${link.url}`, "", "The link works once and expires soon. It works in any browser."].join("\n");
  const html = `<p>Hi ${escapeHtml(name)},</p>
<p><a href="${escapeHtml(link.url)}">Sign in to the VFDA Card Builder</a></p>
<p style="color:#666">The link works once and expires soon. It works in any browser.</p>`;
  const err = await sendEmail(p.email, "Your VFDA Card Builder sign-in link", html, text, `cb-signin:${p.id}:${Date.now()}`);
  return err ? { ok: false, message: "The email didn't go out. Try again in a minute, or text VFDA." } : sent;
}
