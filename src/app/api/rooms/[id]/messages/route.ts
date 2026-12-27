import { randomUUID } from "node:crypto";
import { canAccessRoom, listMessages, readSettings } from "@/lib/chat";
import { sql } from "@/lib/db";
import { json, readJson, refuseCrossSiteWrite } from "@/lib/http";
import { countOf, recentMessageCount } from "@/lib/limits";
import { getSession, withSessionCookie } from "@/lib/session";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession(request, { create: true });
  if (!session) return json({ error: "Chat is full right now. Try again later." }, 503);
  const { id } = await context.params;
  const room = await canAccessRoom(session.profile, id);
  if (!room) return withSessionCookie(json({ error: "Room not found." }, 404), session);
  const after = new URL(request.url).searchParams.get("after") ?? undefined;
  const messages = await listMessages(session.profile, id, after);
  await sql(
    `insert into room_members (room_id, profile_id, last_read_at)
     values ($1, $2, now())
     on conflict (room_id, profile_id) do update set last_read_at = now()`,
    [id, session.profile.id],
  );
  return withSessionCookie(json({ room, messages }), session);
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = refuseCrossSiteWrite(request);
  if (blocked) return blocked;
  const session = await getSession(request);
  if (!session) return json({ error: "Open the chat first, then send a message." }, 401);
  const { id } = await context.params;
  if (session.profile.banned) {
    return withSessionCookie(json({ error: "This account is banned." }, 403), session);
  }
  if (session.profile.muted) {
    return withSessionCookie(json({ error: "You are muted and cannot send messages." }, 403), session);
  }
  const room = await canAccessRoom(session.profile, id);
  if (!room) return withSessionCookie(json({ error: "Room not found." }, 404), session);
  if (room.slug === "announcements" && !session.canAdmin) {
    return withSessionCookie(json({ error: "Only admins can post announcements." }, 403), session);
  }
  const settings = await readSettings();
  if (room.kind === "dm" && !settings.allow_dms) {
    return withSessionCookie(json({ error: "Direct messages are turned off." }, 403), session);
  }
  const body = await readJson<{ body?: string }>(request);
  const text = (body?.body ?? "").replace(/\s+/g, " ").trim();
  if (text.length < 1 || text.length > 2000) {
    return withSessionCookie(json({ error: "Write a message between 1 and 2000 characters." }, 400), session);
  }
  if ((await countOf("messages")) >= 50000) {
    return withSessionCookie(json({ error: "This chat is full. Ask an admin to clear space." }, 429), session);
  }
  if ((await recentMessageCount(session.profile.id)) >= 120) {
    return withSessionCookie(json({ error: "You have sent enough messages for now." }, 429), session);
  }
  const recent = await sql<{ created_at: string }>(
    `select created_at from messages
     where profile_id = $1
     order by created_at desc limit 1`,
    [session.profile.id],
  );
  if (recent[0] && Date.now() - new Date(recent[0].created_at).getTime() < 700) {
    return withSessionCookie(json({ error: "Wait a moment before sending again." }, 429), session);
  }
  const messageId = randomUUID();
  await sql(
    "insert into messages (id, room_id, profile_id, body) values ($1, $2, $3, $4)",
    [messageId, id, session.profile.id, text],
  );
  return withSessionCookie(json({ id: messageId }), session);
}
