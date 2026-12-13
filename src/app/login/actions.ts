"use server";

import { headers } from "next/headers";
import { requestSignInLink } from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/server";

export async function sendSignInLink(email: string): Promise<{ ok: boolean; message: string }> {
  const origin = (await headers()).get("origin");
  return requestSignInLink(createAdminClient(), String(email ?? ""), origin);
}
