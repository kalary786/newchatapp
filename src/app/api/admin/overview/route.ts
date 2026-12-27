import { getAdsConfig } from "@/lib/ads";
import { readSettings } from "@/lib/chat";
import { sql } from "@/lib/db";
import { json } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";
import type { Profile, Room } from "@/lib/types";

export async function GET(request: Request) {
  const session = await getSession(request, { create: true });
  if (!session) return json({ error: "Chat is full right now. Try again later." }, 503);
  if (!session.canAdmin) {
    return withSessionCookie(json({ error: "Admin only." }, 403), session);
  }
  const [settings, rooms, users, stats] = await Promise.all([
    readSettings(),
    sql<Room>("select * from rooms order by archived, kind, name"),
    sql<Profile>(
      `select id, viewer_key, display_name, is_admin, muted, banned, last_seen, created_at
       from profiles where id <> 'system' order by created_at desc limit 100`,
    ),
    sql<{ users: string; messages: string; rooms: string }>(
      `select
         (select count(*)::text from profiles where id <> 'system') as users,
         (select count(*)::text from messages where deleted_at is null) as messages,
         (select count(*)::text from rooms where archived = false) as rooms`,
    ),
  ]);
  const ads = getAdsConfig();
  return withSessionCookie(
    json({
      settings,
      rooms,
      users: users.map((user) => ({
        id: user.id,
        display_name: user.display_name,
        is_admin: user.is_admin,
        muted: user.muted,
        banned: user.banned,
        last_seen: user.last_seen,
        created_at: user.created_at,
      })),
      stats: {
        users: Number(stats[0]?.users ?? 0),
        messages: Number(stats[0]?.messages ?? 0),
        rooms: Number(stats[0]?.rooms ?? 0),
      },
      ads: {
        firebaseReady: ads.firebaseReady,
        adsReady: ads.adsReady,
        sample: ads.sample,
        projectId: ads.firebase?.projectId ?? "",
      },
    }),
    session,
  );
}
