import { randomUUID } from "node:crypto";
import { getIdentity } from "../../cursor/identity";
import { sql } from "./db";
import type { Profile } from "./types";

const GUEST_COOKIE = "mehfil_guest";

export type Session = {
  profile: Profile;
  simulated: boolean;
  setCookie: string | null;
};

function cookieValue(request: Request, name: string) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function guestCookie(id: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${GUEST_COOKIE}=${encodeURIComponent(id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`;
}

function cleanName(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0, 32);
}

async function identityAdmin(request: Request) {
  const identity = await getIdentity(request);
  if (!identity.verified || identity.kind !== "person") {
    return { identity, admin: false, simulated: false, stage: "production" as const };
  }
  const admin =
    identity.appVisibility === "private" ||
    (identity.appVisibility === "team" && identity.teamRole === "admin");
  return { identity, admin, simulated: identity.simulated, stage: identity.stage };
}

async function loadProfile(viewerKey: string) {
  const rows = await sql<Profile>("select * from profiles where viewer_key = $1", [viewerKey]);
  return rows[0] ?? null;
}

async function anyAdmin() {
  const rows = await sql<{ count: string }>(
    "select count(*)::text as count from profiles where is_admin = true and id <> 'system'",
  );
  return Number(rows[0]?.count ?? 0) > 0;
}

export async function getSession(request: Request): Promise<Session> {
  const { identity, admin, simulated, stage } = await identityAdmin(request);
  let viewerKey = "";
  let suggestedName = "";
  let setCookie: string | null = null;

  if (identity.verified) {
    viewerKey = stage === "preview" ? `preview:${identity.sub}` : identity.sub;
    suggestedName = cleanName(identity.name) || (identity.kind === "person" ? "Member" : identity.name);
  } else {
    const existing = cookieValue(request, GUEST_COOKIE);
    const guestId = existing && /^[a-zA-Z0-9:_-]{8,80}$/.test(existing) ? existing : randomUUID();
    if (guestId !== existing) setCookie = guestCookie(guestId);
    viewerKey = `guest:${guestId}`;
    suggestedName = `Guest ${guestId.slice(0, 4)}`;
  }

  let profile = await loadProfile(viewerKey);
  if (!profile) {
    const makeAdmin = admin || !(await anyAdmin());
    const id = randomUUID();
    await sql(
      `insert into profiles (id, viewer_key, display_name, is_admin)
       values ($1, $2, $3, $4)
       on conflict (viewer_key) do nothing`,
      [id, viewerKey, suggestedName || "Guest", makeAdmin],
    );
    profile = (await loadProfile(viewerKey))!;
  } else {
    await sql("update profiles set last_seen = now() where id = $1", [profile.id]);
    if (admin && !profile.is_admin) {
      await sql("update profiles set is_admin = true where id = $1", [profile.id]);
      profile = { ...profile, is_admin: true };
    }
  }

  return { profile, simulated, setCookie };
}

export function withSessionCookie(response: Response, session: Session) {
  if (session.setCookie) response.headers.append("set-cookie", session.setCookie);
  return response;
}

export async function getSettingsMap() {
  const rows = await sql<{ key: string; value: string }>("select key, value from settings");
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function asBool(value: string | undefined, fallback = false) {
  if (value == null) return fallback;
  return value === "true";
}

export { cleanName };
