import { sql } from "@/lib/db";
import { json, readJson, refuseCrossSiteWrite } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const blocked = refuseCrossSiteWrite(request);
  if (blocked) return blocked;
  const session = await getSession(request);
  if (!session) return json({ error: "Admin only." }, 401);
  if (!session.canAdmin) {
    return withSessionCookie(json({ error: "Admin only." }, 403), session);
  }
  const body = await readJson<{
    id?: string;
    name?: string;
    description?: string;
    announcement?: string;
    archived?: boolean;
  }>(request);
  const id = body?.id ?? "";
  if (!id) return withSessionCookie(json({ error: "Pick a room." }, 400), session);
  if (typeof body?.name === "string") {
    const name = body.name.replace(/\s+/g, " ").trim().slice(0, 40);
    if (name.length < 2) return withSessionCookie(json({ error: "Room name is too short." }, 400), session);
    await sql("update rooms set name = $1 where id = $2", [name, id]);
  }
  if (typeof body?.description === "string") {
    await sql("update rooms set description = $1 where id = $2", [body.description.trim().slice(0, 140), id]);
  }
  if (typeof body?.announcement === "string") {
    await sql("update rooms set announcement = $1 where id = $2", [body.announcement.trim().slice(0, 280), id]);
  }
  if (typeof body?.archived === "boolean") {
    await sql("update rooms set archived = $1 where id = $2", [body.archived, id]);
  }
  return withSessionCookie(json({ ok: true }), session);
}
