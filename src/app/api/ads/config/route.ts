import { getAdsConfig } from "@/lib/ads";
import { json } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";

export async function GET(request: Request) {
  const session = await getSession(request);
  return withSessionCookie(json(getAdsConfig()), session);
}
