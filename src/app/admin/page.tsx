import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/admin/forms";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { ButtonLink, Card, EmptyState, Field, linkClass, Notice, PageHeader, StatusBadge, Table, td, tdNum, th, thNum } from "@/components/ui";
import { createClinic } from "@/lib/admin-actions";
import { requireRole } from "@/lib/auth";
import { listBuilders } from "@/lib/builders";
import { emailConfigured } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/server";
import { trelloConfigured, whoAmI } from "@/lib/trello";

export default function AdminPage() {
  return (
    <SignedInPage area="VFDA admin">
      <Suspense fallback={<Loading />}>
        <AdminHome />
      </Suspense>
    </SignedInPage>
  );
}

async function AdminHome() {
  await requireRole("vfda_admin");
  const db = createAdminClient();
  const [{ data: clinics }, { data: doctors }, { data: interviews }, builders] = await Promise.all([
    db.from("clinics").select("id, name, unlock_mode, trello_board_name").order("name"),
    db.from("profiles").select("clinic_id, full_name, email").eq("role", "doctor"),
    db.from("interviews").select("clinic_id, builder_id, status, quality"),
    listBuilders(db, { activeOnly: true }),
  ]);

  const trello = await whoAmI();

  // Cards waiting on VFDA: the office doesn't do most of the card (the doctor can't finish it alone).
  const clinicName = new Map((clinics ?? []).map((c) => [c.id, c.name]));
  const builderOf = new Map(builders.map((b) => [b.id, b]));
  const critical = (interviews ?? []).filter((i) => ((i.quality as { critical?: string[] } | null)?.critical?.length ?? 0) > 0 && builderOf.has(i.builder_id));
  const review = (interviews ?? []).filter(
    (i) => i.status !== "pushed" && (i.quality as { needs_review?: boolean; passed?: boolean } | null)?.needs_review && builderOf.has(i.builder_id),
  );

  return (
    <>
      <PageHeader
        title="Clinics"
        description="Add clinics, link their Trello boards and control which builders each doctor can open."
        actions={<ButtonLink href="/admin/builders">Builders &amp; knowledge base</ButtonLink>}
      />
      {(!trelloConfigured() || !emailConfigured()) && (
        <Notice tone="warning" title="Setup not finished">
          {!trelloConfigured() && <p>Trello isn&apos;t connected: set TRELLO_API_KEY and TRELLO_TOKEN in Vercel. Doctors can interview, but can&apos;t push cards.</p>}
          {!emailConfigured() && <p>Email isn&apos;t set up (RESEND_API_KEY, EMAIL_FROM): sign-in links are shown here for you to send yourself.</p>}
        </Notice>
      )}
      {trelloConfigured() && (
        <Notice tone={trello.ok ? "info" : "danger"} title={trello.ok ? `Trello connected as @${trello.username}${trello.fullName ? ` (${trello.fullName})` : ""}` : "Trello isn't working"}>
          <p>{trello.ok ? "This Trello account must be a member of every clinic's board." : trello.error}</p>
        </Notice>
      )}
      {review.length > 0 && (
        <Notice tone="warning" title={`Needs VFDA review (${review.length})`}>
          <p>These offices don&apos;t do most of a card, so the doctor can&apos;t finish it alone. Review it, then finish it with them (View as doctor, Finish anyway).</p>
          <ul className="list-disc pl-5">
            {review.map((i) => (
              <li key={`${i.clinic_id}-${i.builder_id}`}>
                <Link className={linkClass} href={`/admin/clinics/${i.clinic_id}/b/${builderOf.get(i.builder_id)!.slug}`}>
                  {clinicName.get(i.clinic_id) ?? "Clinic"}: {builderOf.get(i.builder_id)!.name}
                </Link>
              </li>
            ))}
          </ul>
        </Notice>
      )}
      {critical.length > 0 && (
        <Notice tone="danger" title={`Critical gaps flagged (${critical.length})`}>
          <p>The completeness check found critical gaps under the VFDA Mandatory Standards. Resolve them before the affected procedures go live.</p>
          <ul className="list-disc pl-5">
            {critical.map((i) => (
              <li key={`c-${i.clinic_id}-${i.builder_id}`}>
                <Link className={linkClass} href={`/admin/clinics/${i.clinic_id}/b/${builderOf.get(i.builder_id)!.slug}`}>
                  {clinicName.get(i.clinic_id) ?? "Clinic"}: {builderOf.get(i.builder_id)!.name}
                </Link>{" "}
                ({(i.quality as { critical: string[] }).critical.join("; ")})
              </li>
            ))}
          </ul>
        </Notice>
      )}
      <Card title={`All clinics (${clinics?.length ?? 0})`}>
        {!clinics?.length ? (
          <EmptyState title="No clinics yet">Add the first one below.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Clinic</th>
                <th className={th}>Doctors</th>
                <th className={thNum}>Cards pushed</th>
                <th className={th}>Unlock mode</th>
                <th className={th}>Trello board</th>
              </tr>
            </thead>
            <tbody>
              {clinics.map((c) => {
                const docs = (doctors ?? []).filter((d) => d.clinic_id === c.id);
                const pushed = (interviews ?? []).filter((i) => i.clinic_id === c.id && i.status === "pushed").length;
                return (
                  <tr key={c.id}>
                    <td className={td}>
                      <Link href={`/admin/clinics/${c.id}`} className={linkClass}>
                        {c.name}
                      </Link>
                    </td>
                    <td className={td}>{docs.map((d) => d.full_name || d.email).join(", ") || <span className="text-muted">None yet</span>}</td>
                    <td className={tdNum}>
                      {pushed} / {builders.length}
                    </td>
                    <td className={td}>
                      <StatusBadge label={c.unlock_mode === "auto" ? "Auto" : "Manual"} />
                    </td>
                    <td className={td}>{c.trello_board_name ?? <span className="text-muted">Not linked</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      <Card title="Add clinic" description="The doctor gets a sign-in link by email. Every new clinic starts in Auto unlock: only the first builder is open.">
        <ActionForm action={createClinic} submit="Add clinic & send login" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Clinic name" htmlFor="name">
              <input id="name" name="name" required maxLength={200} className="w-full" />
            </Field>
            <Field label="Trello board link" htmlFor="board" helper="Optional now. VFDA's Trello account must be a member of the board.">
              <input id="board" name="board" placeholder="https://trello.com/b/…" className="w-full" />
            </Field>
            <Field label="Doctor's name" htmlFor="doctor">
              <input id="doctor" name="doctor" maxLength={200} placeholder="Dr. Jane Smith" className="w-full" />
            </Field>
            <Field label="Doctor's email" htmlFor="email">
              <input id="email" name="email" type="email" className="w-full" />
            </Field>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
