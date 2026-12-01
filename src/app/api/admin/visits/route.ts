import type { NextRequest } from "next/server";
import { adminGuard } from "@/lib/auth";
import { getVisitSourceStatsSafe, getVisitStatsSafe } from "@/lib/visits";
import { loadOutsideWindow } from "@/lib/window-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Live figures for the admin sidebar "Site visits" counter.
 * Returns { stats: null } when the visit table cannot be read, so the panel
 * keeps working and the counter just shows "unavailable".
 *
 * Outside trading hours a stale client polling this endpoint gets the last
 * snapshot instead of a database query (see window-cache.ts).
 */
export async function GET(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const fresh = req.nextUrl.searchParams.get("fresh") === "1";
  const [statsRes, sourcesRes] = await Promise.all([
    loadOutsideWindow("visits", () => getVisitStatsSafe(), { fresh }),
    loadOutsideWindow("visits-sources", () => getVisitSourceStatsSafe(30), { fresh }),
  ]);
  return Response.json({ stats: statsRes.payload, sources: sourcesRes.payload, cached: statsRes.cached }, { headers: { "cache-control": "no-store" } });
}
