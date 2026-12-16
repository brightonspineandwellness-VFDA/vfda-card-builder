import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BuilderView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { requireRole } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Interview turns, reading uploads and building the card can take a while.
export const maxDuration = 300;

export default function AdminBuilderViewPage({ params }: PageProps<"/admin/clinics/[id]/doctor-view/b/[slug]">) {
  return (
    <SignedInPage area="VFDA admin" tone="dark">
      <Suspense fallback={<Loading />}>
        <View params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function View({ params }: { params: Promise<{ id: string; slug: string }> }) {
  const user = await requireRole("vfda_admin");
  const { id, slug } = await params;
  if (!UUID.test(id)) notFound();
  return <BuilderView clinicId={id} base={`/admin/clinics/${id}/doctor-view`} slug={slug} userId={user.id} doctorName="Doctor" asAdmin />;
}
