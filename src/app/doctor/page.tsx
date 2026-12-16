import { Suspense } from "react";
import { DoctorHomeView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { Notice } from "@/components/ui";
import { requireRole } from "@/lib/auth";

// The Dead Drop upload (an action on this page) has Claude read PDFs, which can take a while.
export const maxDuration = 300;

export default function DoctorPage() {
  return (
    <SignedInPage area="Doctor" tone="dark">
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
