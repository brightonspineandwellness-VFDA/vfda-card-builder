import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BuilderView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { requireRole } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Interview turns, reading uploads and building the card can take a while.
export const maxDuration = 300;

export default function AdminBuilderViewPage({ params, searchParams }: PageProps<"/admin/clinics/[id]/doctor-view/b/[slug]">) {
  return (
    <SignedInPage area="VFDA admin" tone="dark">
      <Suspense fallback={<Loading />}>
        <View params={params} searchParams={searchParams} />
      </Suspense>
    </SignedInPage>
  );
}

async function View({ params, searchParams }: { params: Promise<{ id: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireRole("vfda_admin");
  const { id, slug } = await params;
  const sp = await searchParams;
  const editing = sp.edit === "1";
  if (!UUID.test(id)) notFound();
  return <BuilderView clinicId={id} base={`/admin/clinics/${id}/doctor-view`} slug={slug} userId={user.id} doctorName="Doctor" asAdmin editing={editing} testSent={sp.requested === "1"} />;
}
