import { certificateResponse } from "@/lib/rewards";

// The VA's certificate (PDF) once Shadow is complete.
export async function GET() {
  return certificateResponse();
}
