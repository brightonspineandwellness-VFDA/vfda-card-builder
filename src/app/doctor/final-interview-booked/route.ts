import { finalInterviewBooked } from "@/lib/mission2-downloads";

// The final-interview calendar's "redirect after booking" URL.
export async function GET() {
  return finalInterviewBooked("/doctor");
}
