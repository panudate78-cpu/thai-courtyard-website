"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

function honoursDoNotTrack() {
  const win = window as typeof window & { doNotTrack?: string | null };
  return navigator.doNotTrack === "1" || win.doNotTrack === "1";
}

/**
 * Sends one anonymous page view per public page navigation to /api/track.
 *
 * Runs only inside the public site layout, so the admin panel is never counted.
 * The server applies the same rules again, skips bots, and stores no cookies or
 * IP addresses. Nothing renders, and every failure is silent.
 */
export function VisitTracker() {
  const pathname = usePathname();
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    const landingPage = typeof window !== "undefined" ? window.location.pathname + window.location.search : pathname;
    if (lastSent.current === landingPage) return;
    if (honoursDoNotTrack()) return;
    lastSent.current = landingPage;

    const referrer =
      typeof document !== "undefined" && document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : "";

    let utmSource = "", utmMedium = "", utmCampaign = "", utmContent = "", utmTerm = "", gclid = "", fbclid = "";
    try {
      const params = new URLSearchParams(window.location.search);
      utmSource = params.get("utm_source") || "";
      utmMedium = params.get("utm_medium") || "";
      utmCampaign = params.get("utm_campaign") || "";
      utmContent = params.get("utm_content") || "";
      utmTerm = params.get("utm_term") || "";
      gclid = params.get("gclid") || "";
      fbclid = params.get("fbclid") || "";
      // fbclid can also be in hash for some FB in-app browsers
      if (!fbclid && window.location.hash.includes("fbclid=")) {
        const h = new URLSearchParams(window.location.hash.replace(/^#/, "?"));
        fbclid = h.get("fbclid") || "";
      }
    } catch {}

    try {
      void fetch("/api/track", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: pathname, referrer, utmSource, utmMedium, utmCampaign, utmContent, utmTerm, gclid, fbclid, landingPage }),
        cache: "no-store",
        keepalive: true,
        credentials: "omit",
      }).catch(() => undefined);
    } catch {
      // Analytics must never surface to the visitor.
    }
  }, [pathname]);

  return null;
}
