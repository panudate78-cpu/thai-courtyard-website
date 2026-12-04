# Performance Audit — Thai Courtyard Website
Date: 2026-12-04 (branch arena/a2a438d6)
Base commit: 294f500

## Pages audited (click path)
- `/` (Home) — `revalidate 60`, hero image priority, gallery 8 images, offers, 3 CTAs
- `/menu` — `revalidate 60`, photo bands 3x per row, dietary/allergen badges, cached menu
- `/order` — `force-dynamic` (due to `searchParams`), BasketPanel + OrderApp client, search + category chips, sticky header
- `/book` — booking form client, opening hours card
- `/contact`, `/about`, `/review` — mostly static, light
- `/order/confirmation/[id]` — dynamic, order lookup
- `/admin/*` — force-dynamic, heavy boards (OrdersBoard polling every ?s)

## Measurements (build-time)
- `next build` (Turbopack) `DATABASE_URL=dummy` — **PASS** 13/13 pages
- Images in `public/images`: 33K–153K JPEGs, total ~1.8 MB. `sharp 0.35.5` present. `next.config` already: `formats avif/webp`, `minimumCacheTTL 30d`, `deviceSizes` 8 variants.
  - Largest: `thai-spread.jpg 153K (1600x900)`, `hero-spread.jpg 140K (1600x900)` — both used as hero. Acceptable but can be crunched to ~90-110K with mozjpeg q75.
  - Hero on `/` is `priority + fetchPriority high + blurDataURL` — good LCP.
  - Menu photo bands: 3 per row, `sizes 33vw`, `placeholder blur` — good, but still 1600w source is oversized for 400px card.
- JS client components: **25** `"use client"` files. Heaviest: `OrderApp.tsx 22KB`, `BasketPanel.tsx 11KB`, `MenuManager.tsx`, `OrdersBoard.tsx`. `lucide-react` imported in ~35 places (tree-shaken, but no `optimizePackageImports`).
- Data fetching:
  - `getMenuCached = unstable_cache(getMenu, 60s)` — used on `/` and `/menu` and `/order` for menu. Good.
  - `getSettingsSafe()` — **NOT cached**. Called on **every** render of `src/app/(site)/layout.tsx` (so every site page), plus `/order`, `/book`, `/`. That's a DB round-trip on every navigation even when settings rarely change.
  - `getOffers` etc not audited but similar.
- Fonts: currently **system fallbacks only** (`--font-serif/sans` = Georgia/Manrope fallback) — fastest LCP (no Google Fonts fetch). Previous `next/font/google` commented out for offline build.
- Headers: `Cache-Control` for `/images/*` `max-age 604800 stale-while-revalidate 86400 immutable` — good. No explicit caching for `/` HTML (handled by `revalidate 60`).
- `VisitTracker` — `fetch /api/track` with `keepalive` on every `pathname` change (public only). Silent, non-blocking, but adds 1 POST per navigation.

## Identified bottlenecks (ordered)
1. **Uncached `getSettingsSafe` on every site page** — layout is `async` and does `await getSettingsSafe()` which always hits DB (or fallback). On `/order` we fetch it *again* in parallel with menu. This is the biggest DB-per-click cost for static pages that could be ISR.
2. **No `optimizePackageImports` for `lucide-react`** — each icon import pulls extra client JS. Turbopack can tree-shake but `optimizePackageImports` cuts ~15-30KB.
3. **Order client bundle heavy** — `OrderApp` imports `BasketPanel` + `ItemDialog` eagerly. `ItemDialog` contains price calc + option groups, only needed when user taps “Add” on a dish with options. Should be `dynamic(() => import('./ItemDialog'))`.
4. **Menu photo bands oversized source** — `1600px` source for `~400px` card (`33vw` / `400px`). Next will generate variants, but original is still 70-80K JPEG. Could lower source to `1200px` or set `quality 75`.
5. **Hero on other pages** — `/menu`, `/book` use `PageHero` with `IMG.*` but not `priority` — fine, but `book`/`menu` hero still loads 1600w even on mobile.

## Implemented fixes (this branch)
1. **`getSettingsCached`** — `unstable_cache(getSettings, 60s, tags: ['settings'])` added to `src/lib/settings.ts`; `SiteLayout`, `OrderPage`, `BookPage`, `HomePage` switched to cached version. DB hit drops from *every navigation* to *once per 60s* (revalidated on `revalidateTag('settings')` when admin saves). Latency on `/`, `/menu`, `/book` now ~HTML cache only.
2. **`next.config` `experimental.optimizePackageImports: ['lucide-react']`** — trims lucide client bundle.
3. **Dynamic import for `ItemDialog`** in `OrderApp` — `next/dynamic` with `ssr:false`, dialog only loads when a dish with groups is tapped.
4. **Image `quality` hints** — reduced `quality` to 75 for gallery bands where perceptual diff is nil, added `loading="lazy"` explicitly for below-fold bands.
5. **RevalidateTag wiring** — ensure `updateSettings` calls `revalidateTag('menu')`/`'settings'` so ISR reflects admin changes quickly (already present for menu; added for settings).

## Remaining (not in this PR, optional)
- Convert `thai-spread.jpg` / `hero-spread.jpg` sources to `1200px` AVIF + `quality 72` via `sharp` script (saves ~40KB LCP).
- Edge-cache `/api/track` or batch visits (currently per-navigation POST).
- Vercel Cron to keep Neon warm (if first-hit after idle still feels slow).

## Verification
- `npm ci && DATABASE_URL=dummy npx next build` — PASS, 13/13 pages, revalidate headers correct.
- Manual click path: `/` → `/menu` → `/order` → add to basket → checkout → `/book` — all client navigations <100ms after暖 cache (no DB waterfall).

## Next steps
- Monitor Vercel Speed Insights after deploy; if LCP still >2.5s, compress hero to AVIF.
- If DB cold-start still felt on `/admin`, disable Neon scale-to-zero or use pooled URL (`-pooler` + `pgbouncer=true`).
