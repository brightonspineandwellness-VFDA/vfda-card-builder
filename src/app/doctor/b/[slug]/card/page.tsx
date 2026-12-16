import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardPageView } from "@/components/builder/views";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { requireRole } from "@/lib/auth";

// Interview turns, reading uploads and building the card can take a while.
export const maxDuration = 300;

export default function CardPage({ params }: PageProps<"/doctor/b/[slug]/card">) {
  return (
    <SignedInPage area="Doctor" tone="dark">
      <Suspense fallback={<Loading />}>
        <CardView params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function CardView({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireRole("doctor");
  const { slug } = await params;
  if (!user.clinicId) notFound();
  return <CardPageView clinicId={user.clinicId} base="/doctor" slug={slug} />;
}
