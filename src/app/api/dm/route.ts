import { randomUUID } from "node:crypto";
import { readSettings } from "@/lib/chat";
import { sql } from "@/lib/db";
import { json, readJson, refuseCrossSiteWrite } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";
import type { Profile, Room } from "@/lib/types";

export async function POST(request: Request) {
  const blocked = refuseCrossSiteWrite(request);
  if (blocked) return blocked;
  const session = await getSession(request);
  if (!session) return json({ error: "Open the chat first, then start a direct message." }, 401);
  if (session.profile.banned) {
    return withSessionCookie(json({ error: "This account is banned." }, 403), session);
  }
  const settings = await readSettings();
  if (!settings.allow_dms) {
    return withSessionCookie(json({ error: "Direct messages are turned off." }, 403), session);
  }
  const body = await readJson<{ profileId?: string }>(request);
  const otherId = body?.profileId ?? "";
  if (!otherId || otherId === session.profile.id || otherId === "system") {
    return withSessionCookie(json({ error: "Pick someone to message." }, 400), session);
  }
  const others = await sql<Profile>("select * from profiles where id = $1 and banned = false", [otherId]);
  const other = others[0];
  if (!other) return withSessionCookie(json({ error: "That person is not available." }, 404), session);

  const existing = await sql<Room>(
    `select r.* from rooms r
     where r.kind = 'dm' and r.archived = false
       and exists (select 1 from room_members a where a.room_id = r.id and a.profile_id = $1)
       and exists (select 1 from room_members b where b.room_id = r.id and b.profile_id = $2)
     limit 1`,
    [session.profile.id, other.id],
  );
  if (existing[0]) return withSessionCookie(json({ id: existing[0].id }), session);

  const id = randomUUID();
  const slug = `dm-${id.slice(0, 8)}`;
  await sql(
    `insert into rooms (id, slug, name, description, kind, created_by)
     values ($1, $2, $3, 'Direct message', 'dm', $4)`,
    [id, slug, `${session.profile.display_name} · ${other.display_name}`, session.profile.id],
  );
  await sql(
    `insert into room_members (room_id, profile_id) values ($1, $2), ($1, $3)`,
    [id, session.profile.id, other.id],
  );
  return withSessionCookie(json({ id }), session);
}
