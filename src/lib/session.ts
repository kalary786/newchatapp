import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { getIdentity } from "../../cursor/identity";
import { sql } from "./db";
import type { Profile } from "./types";

const GUEST_COOKIE = "mehfil_guest";
const MAX_PROFILES = 1000;

export type Session = {
  profile: Profile;
  simulated: boolean;
  setCookie: string | null;
  canAdmin: boolean;
  signedIn: boolean;
};

function cookieValue(request: Request, name: string) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function guestCookie(value: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${GUEST_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`;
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

async function guestSecret() {
  const rows = await sql<{ value: string }>("select value from settings where key = $1", ["guest_secret"]);
  if (rows[0]?.value) return rows[0].value;
  const value = randomBytes(32).toString("hex");
  await sql(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do nothing`,
    ["guest_secret", value],
  );
  const again = await sql<{ value: string }>("select value from settings where key = $1", ["guest_secret"]);
  return again[0]?.value || value;
}

function signGuest(id: string, secret: string) {
  return createHmac("sha256", secret).update(id).digest("base64url");
}

function readSignedGuest(raw: string, secret: string) {
  const [id, sig] = raw.split(".");
  if (!id || !sig || !/^[a-zA-Z0-9-]{8,80}$/.test(id)) return "";
  const expected = signGuest(id, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return "";
  return id;
}

async function profileCount() {
  const rows = await sql<{ count: string }>(
    "select count(*)::text as count from profiles where id <> 'system'",
  );
  return Number(rows[0]?.count ?? 0);
}

export async function getSession(
  request: Request,
  options: { create?: boolean } = {},
): Promise<Session | null> {
  const create = options.create ?? false;
  const { identity, admin, simulated, stage } = await identityAdmin(request);
  let viewerKey = "";
  let suggestedName = "";
  let setCookie: string | null = null;
  const signedIn = identity.verified && identity.kind === "person";

  if (identity.verified) {
    viewerKey = stage === "preview" ? `preview:${identity.sub}` : identity.sub;
    suggestedName = cleanName(identity.name) || (identity.kind === "person" ? "Member" : identity.name);
  } else {
    const secret = await guestSecret();
    const existing = readSignedGuest(cookieValue(request, GUEST_COOKIE), secret);
    if (!existing && !create) return null;
    const guestId = existing || randomUUID();
    if (!existing) setCookie = guestCookie(`${guestId}.${signGuest(guestId, secret)}`);
    viewerKey = `guest:${guestId}`;
    suggestedName = `Guest ${guestId.slice(0, 4)}`;
  }

  let profile = await loadProfile(viewerKey);
  if (!profile) {
    if (!create && !signedIn) return null;
    if ((await profileCount()) >= MAX_PROFILES) return null;
    const id = randomUUID();
    await sql(
      `insert into profiles (id, viewer_key, display_name, is_admin)
       values ($1, $2, $3, $4)
       on conflict (viewer_key) do nothing`,
      [id, viewerKey, suggestedName || "Guest", admin],
    );
    profile = (await loadProfile(viewerKey))!;
  } else {
    await sql("update profiles set last_seen = now() where id = $1", [profile.id]);
  }

  if (profile.is_admin !== admin) {
    await sql("update profiles set is_admin = $1 where id = $2", [admin, profile.id]);
    profile = { ...profile, is_admin: admin };
  }

  return { profile, simulated, setCookie, canAdmin: admin, signedIn };
}

export function withSessionCookie(response: Response, session: Session) {
  if (session.setCookie) response.headers.append("set-cookie", session.setCookie);
  return response;
}

export async function getSettingsMap() {
  const rows = await sql<{ key: string; value: string }>("select key, value from settings");
  return Object.fromEntries(
    rows.filter((row) => row.key !== "guest_secret").map((row) => [row.key, row.value]),
  );
}

export function asBool(value: string | undefined, fallback = false) {
  if (value == null) return fallback;
  return value === "true";
}

export { cleanName };
