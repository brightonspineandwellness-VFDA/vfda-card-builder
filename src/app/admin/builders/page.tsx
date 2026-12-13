import Link from "next/link";
import { Suspense } from "react";
import { ActionButton, ActionForm } from "@/components/admin/forms";
import { LabelChip } from "@/components/builder/label-chip";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { Card, Field, linkClass, PageHeader, StatusBadge, Table, td, th } from "@/components/ui";
import { createBuilder, moveBuilder, setBuilderActive } from "@/lib/admin-actions";
import { requireRole } from "@/lib/auth";
import { getVersions, LABEL_COLORS, listBuilders } from "@/lib/builders";
import { createAdminClient } from "@/lib/supabase/server";

export default function BuildersPage() {
  return (
    <SignedInPage area="VFDA admin">
      <Suspense fallback={<Loading />}>
        <Builders />
      </Suspense>
    </SignedInPage>
  );
}

async function Builders() {
  await requireRole("vfda_admin");
  const db = createAdminClient();
  const builders = await listBuilders(db);
  const versions = await getVersions(db, builders.map((b) => b.id));
  const { data: files } = await db.from("knowledge_files").select("builder_id");

  return (
    <>
      <PageHeader
        title="Builders & knowledge base"
        breadcrumbs={[{ label: "Clinics", href: "/admin" }, { label: "Builders" }]}
        description="Each builder is one card's interview. The order here is the auto-unlock order for every clinic."
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <th className={th}>Order</th>
              <th className={th}>Builder</th>
              <th className={th}>Version</th>
              <th className={th}>Knowledge</th>
              <th className={th}>Doctors see it</th>
            </tr>
          </thead>
          <tbody>
            {builders.map((b, n) => (
              <tr key={b.id}>
                <td className={td}>
                  <span className="flex items-center gap-1">
                    <span className="w-5 tabular-nums">{n + 1}</span>
                    <ActionButton action={moveBuilder.bind(null, b.id, "up")} variant="ghost" label={`Move ${b.name} up`}>
                      ↑
                    </ActionButton>
                    <ActionButton action={moveBuilder.bind(null, b.id, "down")} variant="ghost" label={`Move ${b.name} down`}>
                      ↓
                    </ActionButton>
                  </span>
                </td>
                <td className={td}>
                  <span className="flex flex-wrap items-center gap-2">
                    <LabelChip color={b.label_color} name={b.label_name} />
                    <Link href={`/admin/builders/${b.id}`} className={linkClass}>
                      {b.name}
                    </Link>
                  </span>
                </td>
                <td className={td}>v{versions.get(b.current_version_id ?? "")?.version ?? "–"}</td>
                <td className={td}>{(files ?? []).filter((f) => f.builder_id === b.id).length} files</td>
                <td className={td}>
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusBadge label={b.active ? "Live" : "Hidden"} />
                    <ActionButton action={setBuilderActive.bind(null, b.id, !b.active)}>{b.active ? "Hide" : "Make live"}</ActionButton>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Card title="Add a builder" description="New builders start hidden, at the end of the order. Write its prompt, then make it live.">
        <ActionForm action={createBuilder} submit="Create builder">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name doctors see" htmlFor="name">
              <input id="name" name="name" required maxLength={200} placeholder="HOW TO: Insurance Verification" className="w-full" />
            </Field>
            <Field label="Trello card title" htmlFor="card_title" helper="Defaults to the name.">
              <input id="card_title" name="card_title" maxLength={300} className="w-full" />
            </Field>
            <Field label="Label color" htmlFor="color">
              <select id="color" name="color" defaultValue="green" className="w-full">
                {LABEL_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Label name" htmlFor="label_name">
              <input id="label_name" name="label_name" maxLength={100} placeholder="How To" className="w-full" />
            </Field>
            <Field label="Default Trello list" htmlFor="default_list" helper="The list name on clinic boards; the doctor can pick another.">
              <input id="default_list" name="default_list" maxLength={200} placeholder="VFDA Review" className="w-full" />
            </Field>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
