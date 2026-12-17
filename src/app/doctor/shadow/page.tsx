import { Suspense } from "react";
import { ShadowPageView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { Notice } from "@/components/ui";
import { requireRole } from "@/lib/auth";

// Writing the office's drills the first time takes up to a minute.
export const maxDuration = 300;

// Shadow: the VA's first 30 days (Viktor's Show Me Path). The doctor passes one demo a day.
export default function DoctorShadowPage() {
  return (
    <SignedInPage area="Doctor" tone="dark">
      <Suspense fallback={<Loading />}>
        <Shadow />
      </Suspense>
    </SignedInPage>
  );
}

async function Shadow() {
  const user = await requireRole("doctor");
  if (!user.clinicId) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  return <ShadowPageView clinicId={user.clinicId} base="/doctor" />;
}
