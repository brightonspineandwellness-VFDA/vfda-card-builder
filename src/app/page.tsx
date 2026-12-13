import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { missingSupabaseVars } from "@/lib/env";
import { homeFor } from "@/lib/roles";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <Route />
    </Suspense>
  );
}

// Signed in: your own home. Otherwise: sign in. Before setup: what's missing.
async function Route() {
  await connection();
  const missing = missingSupabaseVars();
  if (missing.length) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1>VFDA Card Builder</h1>
        <p className="mt-2 text-muted">Not set up yet. Missing environment variables: {missing.join(", ")}.</p>
      </main>
    );
  }
  const user = await getCurrentUser();
  redirect(user ? homeFor(user.role) : "/login");
}
