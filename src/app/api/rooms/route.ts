import { randomUUID } from "node:crypto";
import { readSettings } from "@/lib/chat";
import { sql } from "@/lib/db";
import { json, readJson, refuseCrossSiteWrite } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export async function POST(request: Request) {
  const blocked = refuseCrossSiteWrite(request);
  if (blocked) return blocked;
  const session = await getSession(request);
  if (session.profile.banned) {
    return withSessionCookie(json({ error: "This account is banned." }, 403), session);
  }
  const settings = await readSettings();
  if (!settings.allow_new_rooms && !session.profile.is_admin) {
    return withSessionCookie(json({ error: "New rooms are closed right now." }, 403), session);
  }
  const body = await readJson<{ name?: string; description?: string }>(request);
  const name = (body?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) {
    return withSessionCookie(json({ error: "Give the room a name." }, 400), session);
  }
  const slugBase = slugify(name) || "room";
  const slug = `${slugBase}-${randomUUID().slice(0, 6)}`;
  const id = randomUUID();
  await sql(
    `insert into rooms (id, slug, name, description, kind, created_by)
     values ($1, $2, $3, $4, 'public', $5)`,
    [id, slug, name, (body?.description ?? "").trim().slice(0, 140), session.profile.id],
  );
  await sql(
    "insert into room_members (room_id, profile_id) values ($1, $2) on conflict do nothing",
    [id, session.profile.id],
  );
  return withSessionCookie(json({ id, slug, name }), session);
}
