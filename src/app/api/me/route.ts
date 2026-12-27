import { json, readJson, refuseCrossSiteWrite } from "@/lib/http";
import { cleanName, getSession, withSessionCookie } from "@/lib/session";
import { sql } from "@/lib/db";

export async function POST(request: Request) {
  const blocked = refuseCrossSiteWrite(request);
  if (blocked) return blocked;
  const session = await getSession(request);
  if (!session) return json({ error: "Open the chat first, then set your name." }, 401);
  if (session.profile.banned) {
    return withSessionCookie(json({ error: "This account is banned." }, 403), session);
  }
  const body = await readJson<{ displayName?: string }>(request);
  const displayName = cleanName(body?.displayName ?? "");
  if (displayName.length < 2) {
    return withSessionCookie(json({ error: "Use a name with at least 2 characters." }, 400), session);
  }
  await sql("update profiles set display_name = $1 where id = $2", [displayName, session.profile.id]);
  return withSessionCookie(json({ ok: true, displayName }), session);
}
