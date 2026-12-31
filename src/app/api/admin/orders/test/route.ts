import { adminGuard } from "@/lib/auth";
import { db } from "@/db";
import { orders, orderItems } from "@/db/schema";
import { ensureDatabase } from "@/db/bootstrap";
import { notifyOrdersChanged } from "@/lib/order-notify";
import { londonNow } from "@/lib/hours";
import crypto from "node:crypto";

export const dynamic = "force-dynamic";

// Remote test ticket — creates a real order row so every polling tablet (auto-print ON) prints it
// Works from anywhere (your phone at home → tablet in shop)
export async function POST() {
  const denied = await adminGuard();
  if (denied) return denied;

  await ensureDatabase();

  const now = londonNow();
  const publicId = crypto.randomBytes(12).toString("base64url");
  // Use a test time 25 mins from now, rounded to next 5 mins, to be a valid slot but still visible today
  const testTime = (() => {
    const mins = now.minutes + 25;
    const rounded = Math.ceil(mins / 5) * 5;
    const h = Math.floor(rounded / 60) % 24;
    const m = rounded % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  })();

  try {
    const [row] = await db
      .insert(orders)
      .values({
        publicId,
        customerName: "🧪 TEST — Remote Print",
        phone: "07000 000000",
        email: null,
        instructions: "TEST TICKET — please discard — remote print check from admin",
        collectionDate: now.date,
        collectionTime: testTime,
        subtotalPence: 100, // £1.00 — obvious test
        itemCount: 1,
        status: "new",
      })
      .returning();

    await db.insert(orderItems).values({
      orderId: row.id,
      menuItemId: null,
      name: "TEST — Kitchen Printer Check",
      options: [],
      unitPricePence: 100,
      quantity: 1,
      lineTotalPence: 100,
    });

    await notifyOrdersChanged();
    return Response.json({ ok: true, id: row.id, number: row.id, publicId, testTime, date: now.date });
  } catch (e) {
    console.error("[orders/test] failed", e);
    return Response.json({ error: "Could not create test order" }, { status: 500 });
  }
}
