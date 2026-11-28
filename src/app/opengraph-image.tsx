import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Thai Courtyard — Authentic Thai Cuisine in East Molesey, near Hampton Court";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Simple, Facebook-safe OG image — solid colours, no data URLs, no absolute-position tricks that Satori can choke on.
// Facebook's scraper previously reported "could not be processed as an image" for the old version with a data-url SVG pattern.
export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#1d1b1a",
          padding: 44,
        }}
      >
        {/* Top bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                background: "#c9a14a",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#1d1b1a",
                fontSize: 22,
                fontWeight: 800,
              }}
            >
              TC
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ color: "#e3c77f", fontSize: 21, letterSpacing: 1, fontWeight: 700 }}>Thai Courtyard</span>
              <span style={{ color: "#faf6ee", fontSize: 10, letterSpacing: 4, opacity: 0.7 }}>EAST MOLESEY • SIMPLY DELICIOUS</span>
            </div>
          </div>
          <div
            style={{
              color: "#e3c77f",
              border: "1px solid rgba(201,161,74,0.45)",
              borderRadius: 999,
              padding: "7px 14px",
              fontSize: 11,
              letterSpacing: 1.4,
            }}
          >
            WALTON ROAD • KT8 0DR
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              background: "rgba(201,161,74,0.14)",
              border: "1px solid rgba(201,161,74,0.32)",
              color: "#e3c77f",
              borderRadius: 999,
              padding: "6px 14px",
              fontSize: 11,
              letterSpacing: 2,
            }}
          >
            ★ AUTHENTIC THAI • FAMILY FRIENDLY • BYOB
          </div>
          <div style={{ display: "flex", flexDirection: "column", lineHeight: 1, gap: 2 }}>
            <span style={{ color: "#faf6ee", fontSize: 62, fontWeight: 800, letterSpacing: -1 }}>Authentic Thai</span>
            <span style={{ color: "#c9a14a", fontSize: 62, fontWeight: 800, letterSpacing: -1 }}>in East Molesey</span>
          </div>
          <div style={{ color: "rgba(250,246,238,0.78)", fontSize: 19, maxWidth: 740, lineHeight: 1.35 }}>
            Dine in, book a table or order for collection — freshly prepared, every time. Near Hampton Court Palace.
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 10 }}>
            <span style={{ background: "rgba(250,246,238,0.1)", color: "rgba(250,246,238,0.75)", padding: "6px 12px", borderRadius: 999, fontSize: 13 }}>
              Tue–Sat 12:00–21:00
            </span>
            <span style={{ background: "rgba(250,246,238,0.1)", color: "rgba(250,246,238,0.75)", padding: "6px 12px", borderRadius: 999, fontSize: 13 }}>
              020 8941 3595
            </span>
          </div>
          <span style={{ color: "#c9a14a", fontSize: 13, letterSpacing: 1 }}>thaicourtyardmolesey.co.uk</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
