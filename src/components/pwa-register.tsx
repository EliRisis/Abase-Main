"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // PWA install is a progressive enhancement; failing silently is fine.
      });
      return;
    }
    // Dev never registers a worker, but one left over from a local production run keeps serving its
    // cached scripts on the same origin, so the page runs stale code. Remove it and its caches.
    navigator.serviceWorker.getRegistrations().then((regs) => {
      if (regs.length === 0) return;
      Promise.all([...regs.map((r) => r.unregister()), caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))]).then(() => {
        // Reload at most once per tab: if a stale worker keeps coming back (e.g. a public/sw.js left by a local
        // production build), reloading on every unregister turned into an endless reload loop.
        if (!navigator.serviceWorker.controller || sessionStorage.getItem("abase-sw-cleaned")) return;
        sessionStorage.setItem("abase-sw-cleaned", "1");
        window.location.reload();
      });
    });
  }, []);

  return null;
}
