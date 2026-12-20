import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProofPageView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { requireRole } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const maxDuration = 120;

export default function AdminProofViewPage({ params }: PageProps<"/admin/clinics/[id]/doctor-view/proof/[key]">) {
  return (
    <SignedInPage area="VFDA admin" tone="dark">
      <Suspense fallback={<Loading />}>
        <View params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function View({ params }: { params: Promise<{ id: string; key: string }> }) {
  await requireRole("vfda_admin");
  const { id, key } = await params;
  if (!UUID.test(id)) notFound();
  return <ProofPageView clinicId={id} base={`/admin/clinics/${id}/doctor-view`} stepKey={key} asAdmin />;
}
