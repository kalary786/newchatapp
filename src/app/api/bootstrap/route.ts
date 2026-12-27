import { getAdsConfig } from "@/lib/ads";
import { listPeople, listRoomsFor, readSettings } from "@/lib/chat";
import { json } from "@/lib/http";
import { getSession, withSessionCookie } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    const [settings, rooms, people] = await Promise.all([
      readSettings(),
      listRoomsFor(session.profile),
      listPeople(session.profile),
    ]);
    const ads = getAdsConfig();
    return withSessionCookie(
      json({
        me: {
          id: session.profile.id,
          displayName: session.profile.display_name,
          isAdmin: session.profile.is_admin,
          muted: session.profile.muted,
          banned: session.profile.banned,
          simulated: session.simulated,
        },
        settings,
        rooms,
        people,
        ads: {
          firebaseReady: ads.firebaseReady,
          adsReady: ads.adsReady,
          sample: ads.sample,
        },
      }),
      session,
    );
  } catch (error) {
    console.error("bootstrap failed", error);
    return json({ error: "Chat could not load. Try again." }, 500);
  }
}
