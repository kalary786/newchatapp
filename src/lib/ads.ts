export type AdsConfig = {
  firebaseReady: boolean;
  adsReady: boolean;
  sample: boolean;
  firebase: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    appId: string;
    measurementId: string;
  } | null;
  adClient: string;
  bannerSlot: string;
  inlineSlot: string;
};

function env(name: string) {
  return process.env[name]?.trim() ?? "";
}

export function getAdsConfig(): AdsConfig {
  const apiKey = env("FIREBASE_API_KEY");
  const authDomain = env("FIREBASE_AUTH_DOMAIN");
  const projectId = env("FIREBASE_PROJECT_ID");
  const appId = env("FIREBASE_APP_ID");
  const measurementId = env("FIREBASE_MEASUREMENT_ID");
  const adClient = env("FIREBASE_AD_CLIENT");
  const bannerSlot = env("FIREBASE_AD_SLOT_BANNER");
  const inlineSlot = env("FIREBASE_AD_SLOT_INLINE");
  const firebaseReady = Boolean(apiKey && authDomain && projectId && appId);
  const adsReady = Boolean(adClient && (bannerSlot || inlineSlot));

  return {
    firebaseReady,
    adsReady,
    sample: !adsReady,
    firebase: firebaseReady
      ? { apiKey, authDomain, projectId, appId, measurementId }
      : null,
    adClient,
    bannerSlot,
    inlineSlot,
  };
}
