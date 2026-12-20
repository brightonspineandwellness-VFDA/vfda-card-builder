import { Suspense } from "react";
import { ProofPageView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { Notice } from "@/components/ui";
import { requireRole } from "@/lib/auth";

// Checking the screenshots takes a little while.
export const maxDuration = 120;

// Mission 02: submit proof for one safehouse step.
export default function DoctorProofPage({ params }: PageProps<"/doctor/proof/[key]">) {
  return (
    <SignedInPage area="Doctor" tone="dark">
      <Suspense fallback={<Loading />}>
        <Proof params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function Proof({ params }: { params: Promise<{ key: string }> }) {
  const user = await requireRole("doctor");
  const { key } = await params;
  if (!user.clinicId) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  return <ProofPageView clinicId={user.clinicId} base="/doctor" stepKey={key} />;
}
