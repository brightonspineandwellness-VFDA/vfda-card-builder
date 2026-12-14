import { Suspense } from "react";
import { DoctorHomeView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { Notice } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export default function DoctorPage() {
  return (
    <SignedInPage area="Doctor">
      <Suspense fallback={<Loading />}>
        <DoctorHome />
      </Suspense>
    </SignedInPage>
  );
}

async function DoctorHome() {
  const user = await requireRole("doctor");
  if (!user.clinicId) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  return <DoctorHomeView clinicId={user.clinicId} base="/doctor" doctorName={user.fullName || undefined} />;
}
