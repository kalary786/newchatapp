import { sql } from "@/lib/db";
import { json, readJson, refuseCrossSiteWrite } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const blocked = refuseCrossSiteWrite(request);
  if (blocked) return blocked;
  const session = await getSession(request);
  if (!session.profile.is_admin) {
    return withSessionCookie(json({ error: "Admin only." }, 403), session);
  }
  const body = await readJson<{
    id?: string;
    muted?: boolean;
    banned?: boolean;
    is_admin?: boolean;
  }>(request);
  const id = body?.id ?? "";
  if (!id || id === "system" || id === session.profile.id) {
    return withSessionCookie(json({ error: "Pick another member to update." }, 400), session);
  }
  if (typeof body?.muted === "boolean") {
    await sql("update profiles set muted = $1 where id = $2", [body.muted, id]);
  }
  if (typeof body?.banned === "boolean") {
    await sql("update profiles set banned = $1 where id = $2", [body.banned, id]);
  }
  if (typeof body?.is_admin === "boolean") {
    await sql("update profiles set is_admin = $1 where id = $2", [body.is_admin, id]);
  }
  return withSessionCookie(json({ ok: true }), session);
}
