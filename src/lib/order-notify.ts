import { pool } from "@/db";

/**
 * Cheap Postgres NOTIFY on the `orders` channel. Every open orders SSE stream
 * (see /api/admin/orders/stream) LISTENs on this channel — a new order or a
 * status change therefore pushes `new-order` to every connected admin client
 * immediately, with no client polling. Never throws: a miss here must never
 * break an order flow, since the order itself already went through.
 */
export async function notifyOrdersChanged(): Promise<void> {
  try {
    await pool.query("select pg_notify('orders', '1')");
  } catch (error) {
    console.warn("[order-notify] could not notify orders channel", error);
  }
}
