import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BuilderView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { requireRole } from "@/lib/auth";

// Interview turns, reading uploads and building the card can take a while.
export const maxDuration = 300;

export default function BuilderPage({ params }: PageProps<"/doctor/b/[slug]">) {
  return (
    <SignedInPage area="Doctor" tone="dark">
      <Suspense fallback={<Loading />}>
        <Builder params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function Builder({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireRole("doctor");
  const { slug } = await params;
  if (!user.clinicId) notFound();
  return <BuilderView clinicId={user.clinicId} base="/doctor" slug={slug} userId={user.id} doctorName={user.fullName || "Doctor"} />;
}
