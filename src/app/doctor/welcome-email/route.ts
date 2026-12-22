import { welcomeEmailDocxResponse } from "@/lib/mission2-downloads";

export async function GET() {
  return welcomeEmailDocxResponse();
}
