import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";

// Star mC-Print3 CloudPRNT — polls every 10s, prints oldest unprinted 'new' order
// Printer config: CloudPRNT Service=ENABLE, ServerURL=https://YOUR_DOMAIN/api/print/star, Polling 10s
// This is the Lite version: no extra table, uses orders.status='new' as queue + marks printed by setting status='accepted' is NOT done — we use a tiny log table.
// For Lite we keep it simple: we track printed order ids in a DB table star_print_log (auto-created).

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function ensurePrintLog() {
  try {
    await db.execute(`
      create table if not exists star_print_log (
        order_id integer primary key,
        printed_at timestamp with time zone not null default now()
      )
    ` as any);
  } catch {}
}

function starMarkup(order: any, items: any[]): string {
  // Star Document Markup — see https://www.star-m.jp/products/s_print/mcprint3/manual/en/
  // Simple receipt, 80mm
  const lines: string[] = [];
  lines.push("[align: center][bold][mag: w 2; h 2]Thai Courtyard[mag: w 1; h 1][lfd: 10]");
  lines.push("[align: center]105 Walton Road, East Molesey KT8 0DR[lfd: 5]");
  lines.push("[align: left][lfd: 10][bold]Order #" + String(order.id).padStart(4, "0") + "  —  " + order.collectionDate + " " + order.collectionTime + "[lfd: 5]");
  lines.push("Customer: " + order.customerName + "  " + order.phone + "[lfd: 5]");
  if (order.instructions) lines.push("Notes: " + order.instructions + "[lfd: 5]");
  lines.push("[lfd: 5][align: left][bold]--------------------------------[lfd: 5]");
  for (const it of items) {
    const opts = Array.isArray(it.options) && it.options.length ? "  " + it.options.map((o: any) => o.choice).join(", ") : "";
    lines.push(`[lfd: 3]${it.quantity} x ${it.name}${opts}[lfd: 2]`);
  }
  lines.push("[lfd: 5][align: left][bold]--------------------------------[lfd: 5]");
  lines.push(`Items: ${order.itemCount}   Total: £${(order.subtotalPence / 100).toFixed(2)}[lfd: 10]`);
  lines.push("[align: center]Pay on collection — thank you![lfd: 10]");
  lines.push("[cut]");
  return lines.join("\n");
}

// GET — printer polls here
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  // Manual test: /api/print/star?test=1  or  ?preview=1  returns a fake receipt without DB
  if (url.searchParams.get("test") === "1" || url.searchParams.get("preview") === "1") {
    const fakeOrder = {
      id: 9999,
      collectionDate: new Date().toISOString().slice(0, 10),
      collectionTime: "19:00",
      customerName: "Test Customer",
      phone: "07123 456789",
      instructions: "Test print — CloudPRNT is working!",
      itemCount: 2,
      subtotalPence: 2450,
    };
    const fakeItems = [
      { quantity: 1, name: "Pad Thai", options: [{ choice: "Chicken" }] },
      { quantity: 1, name: "Green Curry", options: [] },
    ];
    const body = starMarkup(fakeOrder, fakeItems);
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "text/vnd.star.markup; charset=utf-8",
        "Star-CloudPRNT-Job-Token": "test-" + Date.now(),
      },
    });
  }

  // Auth: optional Star-CloudPRNT headers, no API key for Lite (add later if needed)
  await ensurePrintLog();

  try {
    // Find oldest 'new' order not yet printed (not in star_print_log)
    // Use a simple NOT IN subquery via raw SQL for Lite
    const result: any = await db.execute(`
      select o.* from orders o
      left join star_print_log l on l.order_id = o.id
      where o.status = 'new' and l.order_id is null
      order by o.created_at asc
      limit 1
    ` as any);
    const rows = (result as any).rows ?? result;
    const order = Array.isArray(rows) ? rows[0] : null;
    if (!order) {
      // No job — tell printer to wait
      return new NextResponse(null, { status: 204 });
    }

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const body = starMarkup(order, items);

    // Mark as queued/printed so we don't reprint on next poll.
    // Insert into log *before* returning — if printer fails it will POST an error and we can retry manually.
    try {
      await db.execute(`insert into star_print_log (order_id) values (${order.id}) on conflict (order_id) do nothing` as any);
    } catch {}

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "text/vnd.star.markup; charset=utf-8",
        "Star-CloudPRNT-Job-Token": `order-${order.id}-${Date.now()}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[CloudPRNT] GET error", e);
    // Return 204 so printer keeps polling, don't 500
    return new NextResponse(null, { status: 204 });
  }
}

// POST — printer confirms print result (CloudPRNT posts back)
// We just ACK. If printer reports failure, we could delete from log to retry.
export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("star-cloudprnt-job-token") || req.headers.get("Star-CloudPRNT-Job-Token") || "";
    const status = req.headers.get("star-cloudprnt-status-code") || "";
    // Log for debugging
    console.log("[CloudPRNT] POST", { token, status });
    // If you want retry on failure: if status indicates error, delete from log
    // For Lite, just ACK
  } catch {}
  return new NextResponse(JSON.stringify({ jobReady: false }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
