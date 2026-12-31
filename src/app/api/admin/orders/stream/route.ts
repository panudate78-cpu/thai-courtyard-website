import fs from "node:fs";
import path from "node:path";
import { config as loadEnv } from "dotenv";
import { Client } from "pg";
import { adminGuard } from "@/lib/auth";

// Keep the same env-loading contract as src/db/index.ts (dotenv does not override).
loadEnv({ path: path.resolve(process.cwd(), ".env.local") });
loadEnv();

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const KEEPALIVE_MS = 25_000;

async function openListener() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  // Dedicated client, not the shared pool: a LISTEN connection must never be
  // handed to another query, and the admin dashboard can hold this stream
  // open for up to `maxDuration`.
  const client = new Client({ connectionString });
  await client.connect();
  await client.query("LISTEN orders");
  return client;
}

/**
 * SSE channel for the admin orders board.
 *
 * When anything on the server creates or mutates an order, it fires
 * `pg_notify('orders', '1')` (see src/lib/order-notify.ts). The database
 * delivers that notification to every session listening on the `orders`
 * channel, so every connected admin client is pushed an event the instant an
 * order arrives — the client then re-fetches orders once, with no polling.
 *
 * The channel is the one piece that can't be verified from this repo alone:
 * it only works over a session-mode or direct Neon connection (transaction-
 * mode pooling does not support LISTEN/NOTIFY). When the LISTEN connection can
 * not be opened — or the Neon endpoint rejects the channel — this returns 503
 * and the client falls back to the existing window-aware polling loop.
 *
 * Known limits: a held stream holds one lambda + one dedicated connection per
 * admin tab (mirrors the current cost of a polling tab, without the per-tab
 * queries). After the platform timeout the stream closes and the client
 * re-connects automatically.
 */
export async function GET(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  let client: Client;
  try {
    client = await openListener();
  } catch (error) {
    console.error("[orders/stream] could not open LISTEN connection — client will fall back to polling", error);
    return new Response("LISTEN not available", { status: 503 });
  }

  const encoder = new TextEncoder();
  let keepalive: NodeJS.Timeout | null = null;
  let tornDown = false;
  let teardown: () => void = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (bytes: string) => {
        try {
          controller.enqueue(encoder.encode(bytes));
        } catch {
          // The stream is already closed — nothing useful to do.
        }
      };

      const teardownInner = () => {
        if (tornDown) return;
        tornDown = true;
        if (keepalive) clearInterval(keepalive);
        try {
          client.removeAllListeners();
        } catch {}
        try {
          void client.end();
        } catch {}
      };
      teardown = teardownInner;

      const onNotification = () => {
        send("data: new-order\n\n");
      };

      client.on("notification", onNotification);
      // The client killed the connection mid-stream — close our end too.
      client.on("error", () => {
        teardownInner();
        try {
          controller.close();
        } catch {}
      });

      // Comment lines are ignored by EventSource and keep the connection
      // warm without wasting a query.
      send(": connected\n\n");
      keepalive = setInterval(() => send(": keepalive\n\n"), KEEPALIVE_MS);

      req.signal?.addEventListener(
        "abort",
        () => {
          teardownInner();
          try {
            controller.close();
          } catch {}
        },
        { once: true },
      );
    },
    cancel() {
      teardown();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Connection": "keep-alive",
      // Disable proxy buffering so events reach the browser immediately.
      "X-Accel-Buffering": "no",
    },
  });
}
