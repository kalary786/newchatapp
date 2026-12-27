import { sql } from "./db";
import { asBool, getSettingsMap } from "./session";
import type { Message, Profile, Room, Settings } from "./types";

export async function readSettings(): Promise<Settings> {
  const map = await getSettingsMap();
  return {
    site_name: map.site_name || "Mehfil",
    welcome: map.welcome || "",
    ads_enabled: asBool(map.ads_enabled, true),
    ads_banner: asBool(map.ads_banner, true),
    ads_inline: asBool(map.ads_inline, true),
    allow_dms: asBool(map.allow_dms, true),
    allow_new_rooms: asBool(map.allow_new_rooms, true),
    announcement: map.announcement || "",
  };
}

export async function listRoomsFor(profile: Profile): Promise<Room[]> {
  return sql<Room>(
    `select r.*,
            (
              select count(*)::int from messages m
              where m.room_id = r.id
                and m.deleted_at is null
                and m.created_at > coalesce(rm.last_read_at, 'epoch'::timestamptz)
                and m.profile_id <> $1
            ) as unread,
            (
              select m.body from messages m
              where m.room_id = r.id and m.deleted_at is null
              order by m.created_at desc limit 1
            ) as last_message,
            (
              select m.created_at from messages m
              where m.room_id = r.id and m.deleted_at is null
              order by m.created_at desc limit 1
            ) as last_at,
            (
              select p.display_name
              from room_members other
              join profiles p on p.id = other.profile_id
              where other.room_id = r.id and other.profile_id <> $1
              limit 1
            ) as peer_name
     from rooms r
     left join room_members rm on rm.room_id = r.id and rm.profile_id = $1
     where r.archived = false
       and (
         r.kind = 'public'
         or exists (
           select 1 from room_members mine
           where mine.room_id = r.id and mine.profile_id = $1
         )
       )
     order by r.kind, r.name`,
    [profile.id],
  );
}

export async function canAccessRoom(profile: Profile, roomId: string) {
  const rooms = await sql<Room>("select * from rooms where id = $1", [roomId]);
  const room = rooms[0];
  if (!room || room.archived) return null;
  if (room.kind === "public" || profile.is_admin) return room;
  const members = await sql(
    "select 1 from room_members where room_id = $1 and profile_id = $2",
    [roomId, profile.id],
  );
  return members.length > 0 ? room : null;
}

export async function listMessages(profile: Profile, roomId: string, after?: string) {
  const params: unknown[] = [roomId, profile.id];
  let extra = "";
  if (after) {
    params.push(after);
    extra = "and m.created_at > $3";
  }
  return sql<Message>(
    `select m.id, m.room_id, m.profile_id, p.display_name, m.body, m.created_at, m.deleted_at,
            (m.profile_id = $2) as mine
     from messages m
     join profiles p on p.id = m.profile_id
     where m.room_id = $1 ${extra}
     order by m.created_at asc
     limit 200`,
    params,
  );
}

export async function listPeople(profile: Profile) {
  return sql<Pick<Profile, "id" | "display_name" | "last_seen" | "is_admin">>(
    `select id, display_name, last_seen, is_admin
     from profiles
     where id <> 'system' and id <> $1 and banned = false
     order by last_seen desc
     limit 50`,
    [profile.id],
  );
}
