import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SITE } from "@/lib/site";
import "./globals.css";

// Fonts: previously used next/font/google (Cormorant + Manrope) but offline sandbox build cannot fetch Google Fonts.
// We keep system fallbacks (fastest LCP) and let next/font be re-enabled in Vercel if desired via env.
// To re-enable self-hosted Google fonts on Vercel, uncomment the block below — offline builds will then need internet.
// import { Cormorant_Garamond, Manrope } from "next/font/google";
// const cormorant = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-serif", display: "swap", weight: ["400","500","600","700"] });
// const manrope = Manrope({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

const title = "Thai Courtyard | Authentic Thai Restaurant in East Molesey";
const description = SITE.description;

// Facebook's scraper previously choked on /opengraph-image when it contained a data-URL SVG pattern
// ("could not be processed as an image"). We now serve a pre-rendered JPEG that Facebook always accepts
// as the PRIMARY og:image, with the edge-generated card as a secondary fallback.
// 1200×630 is Facebook's ideal 1.91:1 — this file is 109 KB, fast to scrape.
const ogPrimary = {
  url: `${SITE.url}/images/og-facebook.jpg`,
  width: 1200,
  height: 630,
  alt: "Thai Courtyard — Authentic Thai Cuisine in East Molesey, near Hampton Court",
};

const ogGenerated = {
  url: `${SITE.url}/opengraph-image`,
  width: 1200,
  height: 630,
  alt: "Thai Courtyard — Authentic Thai Cuisine in East Molesey, near Hampton Court",
};

const ogFallback = {
  url: `${SITE.url}/images/hero-spread.jpg`,
  width: 1800,
  height: 1013,
  alt: "A table spread of authentic Thai dishes at Thai Courtyard, East Molesey — curries, salads and stir-fries",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: title, template: "%s | Thai Courtyard East Molesey" },
  description,
  applicationName: SITE.name,
  generator: "Next.js",
  referrer: "origin-when-cross-origin",
  keywords: [
    "Thai restaurant East Molesey",
    "Thai restaurant Hampton Court",
    "Thai takeaway East Molesey",
    "Thai takeaway KT8",
    "Thai food Molesey",
    "Thai collection KT8",
    "Thai restaurant near Hampton Court Palace",
    "Thai delivery East Molesey",
    "Best Thai restaurant Surrey",
    "Authentic Thai food East Molesey",
    "Walton Road restaurant",
    "Thai Courtyard",
    "Thai Courtyard East Molesey",
    "Family friendly Thai restaurant Surrey",
    "BYOB Thai restaurant East Molesey",
    "East Molesey restaurants",
  ],
  authors: [{ name: "Thai Courtyard", url: SITE.url }],
  creator: "Thai Courtyard",
  publisher: "Thai Courtyard",
  alternates: {
    canonical: "/",
    languages: { "en-GB": "/" },
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: SITE.fullName,
    title,
    description,
    url: SITE.url,
    images: [ogPrimary, ogGenerated, ogFallback],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [ogPrimary.url],
    creator: "@thaicourtyard",
  },
  facebook: {
    appId: SITE.facebookAppId,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-video-preview": -1,
      "max-snippet": -1,
    },
  },
  formatDetection: { telephone: true, address: true, email: false },
  category: "restaurant",
  classification: "Restaurant",
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } } : {}),
  },
  other: {
    "geo.region": "GB-SRY",
    "geo.placename": "East Molesey",
    "geo.position": `${SITE.geo.lat};${SITE.geo.lng}`,
    ICBM: `${SITE.geo.lat}, ${SITE.geo.lng}`,
    // Fixes Sharing Debugger "Missing fb:app_id" warning for /order & /book
    "fb:app_id": SITE.facebookAppId,
  },
};

export const viewport: Viewport = {
  themeColor: "#1d1b1a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB">
      <head>
        <link rel="dns-prefetch" href="https://www.google.com" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
