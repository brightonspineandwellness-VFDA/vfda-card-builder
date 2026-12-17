import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShadowPageView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { requireRole } from "@/lib/auth";

// Writing the office's drills the first time takes up to a minute.
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// VFDA sees a clinic's Shadow page exactly as its doctor does.
export default function DoctorViewShadowPage({ params }: PageProps<"/admin/clinics/[id]/doctor-view/shadow">) {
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
  return <ShadowPageView clinicId={id} base={`/admin/clinics/${id}/doctor-view`} asAdmin />;
}
