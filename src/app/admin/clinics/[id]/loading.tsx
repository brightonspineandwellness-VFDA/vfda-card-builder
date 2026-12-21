import { Loading, SignedInPage } from "@/components/signed-in-page";

// Shown the moment an admin opens a clinic, while its page loads (it runs many queries).
export default function ClinicLoading() {
  return (
    <SignedInPage area="VFDA admin">
      <Loading />
    </SignedInPage>
  );
}
