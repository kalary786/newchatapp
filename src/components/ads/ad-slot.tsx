"use client";

import { useEffect, useRef } from "react";

type AdsConfig = {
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

declare global {
  interface Window {
    adsbygoogle?: unknown[];
    mehfilFirebaseReady?: boolean;
  }
}

function loadScript(src: string, key: string) {
  if (document.querySelector(`script[data-mehfil="${key}"]`)) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.mehfil = key;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("script failed"));
    document.head.appendChild(script);
  });
}

async function ensureFirebase(config: AdsConfig) {
  if (!config.firebase || window.mehfilFirebaseReady) return;
  await loadScript("https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js", "firebase-app");
  await loadScript(
    "https://www.gstatic.com/firebasejs/11.6.0/firebase-analytics-compat.js",
    "firebase-analytics",
  );
  const firebase = (window as unknown as { firebase?: { initializeApp: (c: unknown) => unknown; analytics: () => { logEvent: (n: string) => void } } }).firebase;
  if (!firebase) return;
  firebase.initializeApp(config.firebase);
  if (config.firebase.measurementId) {
    firebase.analytics().logEvent("ad_slot_ready");
  }
  window.mehfilFirebaseReady = true;
}

function loadAdSense(client: string) {
  if (document.querySelector(`script[data-mehfil-ads="${client}"]`)) return;
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  script.crossOrigin = "anonymous";
  script.dataset.mehfilAds = client;
  document.head.appendChild(script);
}

export function AdSlot({
  config,
  kind,
  enabled,
}: {
  config: AdsConfig | null;
  kind: "banner" | "inline";
  enabled: boolean;
}) {
  const pushed = useRef(false);

  useEffect(() => {
    if (!config || !enabled) return;
    void ensureFirebase(config).catch(() => undefined);
    if (!config.adsReady || !config.adClient) return;
    loadAdSense(config.adClient);
    if (pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ad blockers or a missing slot should not break chat.
    }
  }, [config, enabled]);

  if (!enabled) return null;

  if (!config || config.sample) {
    return (
      <aside className="rounded-2xl border border-dashed border-amber-400/40 bg-amber-400/8 px-4 py-3 text-sm text-amber-50/90">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-amber-300 uppercase">Sample ad</p>
        <p className="mt-1 font-medium">Firebase ads will show here</p>
        <p className="mt-1 text-xs text-amber-100/70">
          Add the Firebase and ad values in App Secrets. Until then this placeholder keeps the layout ready.
        </p>
      </aside>
    );
  }

  const slot = kind === "banner" ? config.bannerSlot : config.inlineSlot;
  if (!slot) return null;

  return (
    <aside className="overflow-hidden rounded-2xl border border-white/10 bg-black/20">
      <ins
        className="adsbygoogle block min-h-20"
        style={{ display: "block" }}
        data-ad-client={config.adClient}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
