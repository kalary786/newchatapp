import { sql } from "./db";

export async function countOf(table: "messages" | "rooms") {
  const rows = await sql<{ count: string }>(`select count(*)::text as count from ${table}`);
  return Number(rows[0]?.count ?? 0);
}

export async function recentMessageCount(profileId: string) {
  const rows = await sql<{ count: string }>(
    `select count(*)::text as count from messages
     where profile_id = $1 and created_at > now() - interval '1 hour'`,
    [profileId],
  );
  return Number(rows[0]?.count ?? 0);
}

export async function roomsCreatedBy(profileId: string) {
  const rows = await sql<{ count: string }>(
    `select count(*)::text as count from rooms where created_by = $1 and kind = 'public'`,
    [profileId],
  );
  return Number(rows[0]?.count ?? 0);
}
