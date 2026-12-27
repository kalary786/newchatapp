import { sql } from "@/lib/db";
import { json, readJson, refuseCrossSiteWrite } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";

const KEYS = [
  "site_name",
  "welcome",
  "ads_enabled",
  "ads_banner",
  "ads_inline",
  "allow_dms",
  "allow_new_rooms",
  "announcement",
] as const;

export async function POST(request: Request) {
  const blocked = refuseCrossSiteWrite(request);
  if (blocked) return blocked;
  const session = await getSession(request);
  if (!session) return json({ error: "Admin only." }, 401);
  if (!session.canAdmin) {
    return withSessionCookie(json({ error: "Admin only." }, 403), session);
  }
  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return withSessionCookie(json({ error: "Send the settings to save." }, 400), session);

  for (const key of KEYS) {
    if (!(key in body)) continue;
    const raw = body[key];
    const value =
      typeof raw === "boolean" ? String(raw) : String(raw ?? "").trim().slice(0, 280);
    if (key === "site_name" && value.length < 2) {
      return withSessionCookie(json({ error: "Site name is too short." }, 400), session);
    }
    await sql(
      `insert into settings (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value`,
      [key, value],
    );
  }
  return withSessionCookie(json({ ok: true }), session);
}
