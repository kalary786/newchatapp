import { getAdsConfig } from "@/lib/ads";
import { json } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";

export async function GET(request: Request) {
  const session = await getSession(request, { create: true });
  if (!session) return json({ error: "Chat is full right now. Try again later." }, 503);
  return withSessionCookie(json(getAdsConfig()), session);
}
