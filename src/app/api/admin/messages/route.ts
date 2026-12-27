import { sql } from "@/lib/db";
import { json, readJson, refuseCrossSiteWrite } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const blocked = refuseCrossSiteWrite(request);
  if (blocked) return blocked;
  const session = await getSession(request);
  if (!session) return json({ error: "Open the chat first." }, 401);
  const body = await readJson<{ id?: string }>(request);
  const id = body?.id ?? "";
  if (!id) return withSessionCookie(json({ error: "Pick a message." }, 400), session);
  const rows = await sql<{ profile_id: string }>("select profile_id from messages where id = $1", [id]);
  const message = rows[0];
  if (!message) return withSessionCookie(json({ error: "Message not found." }, 404), session);
  if (message.profile_id !== session.profile.id && !session.canAdmin) {
    return withSessionCookie(json({ error: "You can only delete your own messages." }, 403), session);
  }
  await sql("update messages set deleted_at = now(), body = '' where id = $1", [id]);
  return withSessionCookie(json({ ok: true }), session);
}
