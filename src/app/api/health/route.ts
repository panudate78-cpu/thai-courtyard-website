export const dynamic = "force-dynamic";

/**
 * Liveness probe — intentionally does NOT query the database.
 *
 * Historically this ran `select 1` on every ping, which made an uptime monitor
 * polling this endpoint every few minutes keep the Neon compute awake (and
 * billed) around the clock. A liveness probe only proves the app can serve a
 * request — database reachability is no longer part of it. Check the database
 * from the admin panel / Neon console instead.
 */
export async function GET() {
  return Response.json({ ok: true });
}
