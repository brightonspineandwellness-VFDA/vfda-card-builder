import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DoctorHomeView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { requireRole } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// VFDA sees a clinic exactly as its doctor does.
// The Dead Drop upload (an action on this page) has Claude read PDFs, which can take a while.
export const maxDuration = 300;

export default function DoctorViewPage({ params }: PageProps<"/admin/clinics/[id]/doctor-view">) {
  return (
    <SignedInPage area="VFDA admin" tone="dark">
      <Suspense fallback={<Loading />}>
        <View params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function View({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("vfda_admin");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  return <DoctorHomeView clinicId={id} base={`/admin/clinics/${id}/doctor-view`} asAdmin />;
}
