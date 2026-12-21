import { redirect } from "next/navigation";

// The clinics list lives on the admin home (the "Clinics" breadcrumb and typed URLs land here).
export default function ClinicsIndex() {
  redirect("/admin");
}
