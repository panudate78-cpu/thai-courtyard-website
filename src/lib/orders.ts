import crypto from "node:crypto";
import { asc, desc, eq, inArray, or } from "drizzle-orm";
import { db, pool } from "@/db";
import { ensureDatabase } from "@/db/bootstrap";
import { ensureCustomersTable } from "@/db/ensure-customers";
import { withDatabaseError } from "./db-error";
import {
  customers,
  orderItems,
  orders,
  gloriaFoodCustomers,
} from "@/db/schema";
import {
  orderCustomerEmail,
  orderReadyEmail,
  orderRestaurantEmail,
  restaurantEmail,
  sendMail,
  type MailResult,
} from "./email";
import { orderNumber } from "./format";
import type { HolidayHour } from "./business/settings-model";
import { getHolidayHours } from "./business/christmas-holidays";
import { addDays, hoursFor, isValidCollectionSlot, isValidDateString, londonNow, toMinutes } from "./hours";
import { getMenu } from "./menu";
import { getSettings, toSlotConfig } from "./settings";
import { ORDER_STATUSES, type MenuItem, type OrderOption, type OrderStatus, type OrderView, type Settings } from "./types";

type OrderRow = typeof orders.$inferSelect;
type OrderItemRow = typeof orderItems.$inferSelect;

export class OrderError extends Error {
  status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.status = status;
  }
}

export type OrderInput = {
  items: { itemId: number; quantity: number; choiceIds: number[] }[];
  collectionDate: string;
  collectionTime: string;
  name: string;
  phone: string;
  email: string | null;
  instructions: string | null;
};

function toStatus(value: string): OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value) ? (value as OrderStatus) : "new";
}

function toView(
  o: OrderRow,
  items: OrderItemRow[],
  customerStatus?: string,
): OrderView {
return {
  id: o.id,
  number: orderNumber(o.id),
  publicId: o.publicId,
  customerName: o.customerName,
  phone: o.phone,
  email: o.email,
  instructions: o.instructions,
  collectionDate: o.collectionDate,
  collectionTime: o.collectionTime,
  subtotalPence: o.subtotalPence,
  itemCount: o.itemCount,
  status: toStatus(o.status),
  emailStatus: o.emailStatus,
  createdAt: o.createdAt.toISOString(),

  customerStatus,

  items: items.map((i) => ({
    id: i.id,
    name: i.name,
    quantity: i.quantity,
    unitPricePence: i.unitPricePence,
    lineTotalPence: i.lineTotalPence,
    options: Array.isArray(i.options) ? i.options : [],
    })),
  };
}

async function withItems(rows: OrderRow[]): Promise<OrderView[]> {
  if (!rows.length) return [];
  await ensureCustomersTable();
  const items = await db
    .select()
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(orderItems.id));
  const byOrder = new Map<number, OrderItemRow[]>();
  for (const item of items) {
    const list = byOrder.get(item.orderId) ?? [];
    list.push(item);
    byOrder.set(item.orderId, list);
  }
  // Fetch only the customers that could match this page of orders (matched on the
  // normalised UK phone, checked again in JS below) instead of the whole table.
  const pagePhones = [...new Set(rows.map((r) => normalisePhone(r.phone ?? "")))];
  const customerRows = pagePhones.length
    ? await withDatabaseError(() =>
        pool.query<{
          id: number;
          name: string | null;
          phone: string | null;
          email: string | null;
          orders: number | null;
          spend: string | null;
          lastOrderDate: string | null;
          marketingConsent: string | null;
          source: string | null;
        }>(
          `select id, name, phone, email, orders, spend,
                  last_order_date as "lastOrderDate",
                  marketing_consent as "marketingConsent",
                  source
             from customers
            where regexp_replace(
                      regexp_replace(
                        regexp_replace(
                          regexp_replace(coalesce(phone, ''), '\s+', '', 'g'),
                          '[()-]', '', 'g'
                        ),
                        '^\+44', '0'
                      ),
                      '^44', '0'
                    ) = any($1::text[])
            order by id asc`,
          [pagePhones.length ? pagePhones : [""]],
        ),
      ).then((r) => r.rows)
    : [];

  return rows.map((r) => {
    const customer = customerRows.find(
      (c) =>
        normalisePhone(c.phone ?? "") ===
        normalisePhone(r.phone ?? ""),
    );
    let customerStatus = "🆕 NEW CUSTOMER";
    if (customer?.orders && customer.orders >= 10) {
      customerStatus = "👑 VIP CUSTOMER";
    } else if (customer?.orders && customer.orders >= 5) {
      customerStatus = "⭐ GOLD CUSTOMER";
    } else if (customer?.orders && customer.orders >= 2) {
      customerStatus = "🟢 RETURNING CUSTOMER";
    }

    return toView(
      r,
      byOrder.get(r.id) ?? [],
      customerStatus,
    );
  });
}

/** Validates the basket against the live menu (server-side pricing) and stores the order. */
export async function createOrder(input: OrderInput): Promise<{ order: OrderView; settings: Settings }> {
  const settings = await getSettings();
  const holidays = await getHolidayHours().catch(() => [] as HolidayHour[]);
  if (!settings.orderingEnabled) {
    throw new OrderError(settings.pausedMessage || "Online ordering is currently paused. Please call us to place your order.", 409);
  }
  {
    const cfg = toSlotConfig(settings);
    const nowLondon = londonNow();
    const strictOk = isValidCollectionSlot(input.collectionDate, input.collectionTime, cfg, 10, holidays);
    if (!strictOk) {
      // Slots are not critical per owner — allow any collection within opening hours until 21:00
      // Permissive check: date within range, not closed, weekday open, time < close (21:00)
      const t = input.collectionTime;
      const d = input.collectionDate;
      const timeOk = /^\d{2}:\d{2}$/.test(t);
      const dateOk = isValidDateString(d);
      const notClosed = !cfg.closedDates.includes(d);
      const hours = hoursFor(d, holidays);
      const mins = timeOk ? toMinutes(t) : -1;
      // withinHours: normally < close (21:00), but allow up to 90 mins after close for today's orders placed before close (30-min lead near 9pm)
      let withinHours = false;
      if (hours) {
        const openMin = toMinutes(hours.open);
        const closeMin = toMinutes(hours.close);
        let maxMin = closeMin;
        if (d === nowLondon.date && nowLondon.minutes < closeMin) {
          // Owner: take orders until 21:00, collection 30 min after still ok
          maxMin = closeMin + 90;
        }
        withinHours = mins >= openMin && mins < maxMin;
        // Handle overflow past midnight for maxMin > 1440 (e.g. 21:00+90=22:30) — mins will be < 1440 anyway
      }
      const notPast = d > nowLondon.date || (d === nowLondon.date && mins >= nowLondon.minutes - 10);
      const withinWindow = dateOk && d >= nowLondon.date && d <= addDays(nowLondon.date, Math.max(1, cfg.maxDaysAhead) - 1);
      if (!(timeOk && dateOk && notClosed && withinHours && notPast && withinWindow)) {
        throw new OrderError("Sorry, that collection time is no longer available. Please choose another time.");
      }
    }
  }
const existingCustomer = await findCustomerByPhone(
  normalisePhone(input.phone)
);

const menu = await getMenu();
  const itemMap = new Map<number, MenuItem>();
  for (const c of menu) for (const i of c.items) itemMap.set(i.id, i);

  // Express Lunch: collection must be Tue–Sat 12:00–15:00
  {
    const catByItemId = new Map<number, string>();
    for (const c of menu) for (const i of c.items) catByItemId.set(i.id, c.name);
    const hasExpressLunch = input.items.some((li) => {
      const cat = catByItemId.get(li.itemId);
      return cat ? /set lunch|express lunch/i.test(cat) : false;
    });
    if (hasExpressLunch) {
      const mins = (() => { const [h, m] = input.collectionTime.split(":").map(Number); return (h || 0) * 60 + (m || 0); })();
      const dow = (() => { const [y, mo, d] = input.collectionDate.split("-").map(Number); return new Date(Date.UTC(y || 1970, (mo || 1) - 1, d || 1)).getUTCDay(); })();
      if (![2, 3, 4, 5, 6].includes(dow) || mins < 12 * 60 || mins >= 15 * 60) {
        throw new OrderError("Express Lunch is only available Tue–Sat for collection between 12:00 and 15:00. Please choose a lunchtime slot or remove Express Lunch items.");
      }
    }
  }

  const lines = input.items.map((line) => {
    const item = itemMap.get(line.itemId);
    if (!item || !item.available) {
      throw new OrderError(`Sorry, ${item?.name ?? "an item in your basket"} is currently unavailable. Please remove it and try again.`);
    }
    const chosen = new Set(line.choiceIds);
    const used = new Set<number>();
    const options: OrderOption[] = [];
    let unit = item.pricePence;
    for (const group of item.groups) {
      const picks = group.choices.filter((c) => chosen.has(c.id));
      if (group.required && picks.length === 0) {
        throw new OrderError(`Please choose a ${group.name.replace(/^choice of /i, "").toLowerCase()} for ${item.name}.`);
      }
      if (picks.length > Math.max(1, group.maxSelect)) throw new OrderError(`Too many options selected for ${item.name}.`);
      for (const pick of picks) {
        if (!pick.available) throw new OrderError(`${pick.name} is currently unavailable for ${item.name}.`);
        used.add(pick.id);
        unit += pick.pricePence;
        options.push({ group: group.name, choice: pick.name, pricePence: pick.pricePence });
      }
    }
    for (const id of chosen) {
      if (!used.has(id)) throw new OrderError(`An option for ${item.name} is no longer available. Please re-add it.`);
    }
    return {
      menuItemId: item.id,
      name: item.name,
      options,
      unitPricePence: unit,
      quantity: line.quantity,
      lineTotalPence: unit * line.quantity,
    };
  });

  const subtotalPence = lines.reduce((sum, l) => sum + l.lineTotalPence, 0);
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
  const publicId = crypto.randomBytes(12).toString("base64url");

  const order = await db.transaction(async (tx) => {
  const [row] = await tx
    .insert(orders)
    .values({
      publicId,
      customerName: input.name,
      phone: input.phone,
      email: input.email,
      instructions: input.instructions,
      collectionDate: input.collectionDate,
      collectionTime: input.collectionTime,
      subtotalPence,
      itemCount,
    })
    .returning();

  const itemRows = await tx
    .insert(orderItems)
    .values(lines.map((l) => ({ ...l, orderId: row.id })))
    .returning();

  if (existingCustomer) {
    await tx
      .update(customers)
      .set({
        orders: (existingCustomer.orders ?? 0) + 1,
        spend: String(
          Number(existingCustomer.spend ?? 0) +
          subtotalPence / 100
        ),
        lastOrderDate: input.collectionDate,
        email: input.email,
        name: input.name,
      })
      .where(eq(customers.id, existingCustomer.id));
  } else {
    await tx.insert(customers).values({
      name: input.name,
      phone: normalisePhone(input.phone),
      email: input.email,
      orders: 1,
      spend: String(subtotalPence / 100),
      lastOrderDate: input.collectionDate,
      source: "thai-courtyard",
    });
  }

  return toView(row, itemRows);
});

return { order, settings };
}
export async function sendOrderNotifications(order: OrderView, settings: Settings) {
  const to = restaurantEmail(settings);
  const restaurantMail = orderRestaurantEmail(order);
  let result: MailResult = "logged";
  if (to) {
    result = await sendMail({ to, ...restaurantMail, replyTo: order.email });
  } else {
    console.info("[email:no-recipient] order email skipped — no recipient configured");
  }
  if (order.email) await sendMail({ to: order.email, ...orderCustomerEmail(order) });
  await db.update(orders).set({ emailStatus: result }).where(eq(orders.id, order.id));
}

export async function sendOrderReadyEmail(order: OrderView) {
  if (order.email) await sendMail({ to: order.email, ...orderReadyEmail(order) });
}

export async function getOrderByPublicId(publicId: string) {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(publicId)) return null;
  await ensureDatabase();
  const rows = await db.select().from(orders).where(eq(orders.publicId, publicId)).limit(1);
  const [view] = await withItems(rows);
  return view ?? null;
}

export async function listOrders({ scope, limit = 250 }: { scope: "live" | "all"; limit?: number }) {
  await ensureDatabase();
  if (scope === "live") {
    const today = londonNow().date;
    const rows = await db
      .select()
      .from(orders)
      .where(or(inArray(orders.status, ["new", "accepted", "ready"]), eq(orders.collectionDate, today)))
      .orderBy(asc(orders.collectionDate), asc(orders.collectionTime), asc(orders.id))
      .limit(limit);
    return withItems(rows);
  }
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(limit);
  return withItems(rows);
}
function normalisePhone(phone: string) {
  return phone
    .trim()
    .replace(/\s+/g, "")
    .replace(/[()-]/g, "")
    .replace(/^\+44/, "0")
    .replace(/^44/, "0");
}

export async function getCustomerStats() {
  const rows = await db
    .select()
    .from(orders);

  const customers = new Map();

  for (const order of rows) {
    const key = normalisePhone(order.phone);

    if (!customers.has(key)) {
      customers.set(key, {
        name: order.customerName,
        phone: normalisePhone(order.phone),
        email: order.email,
        orders: 0,
        spend: 0,
        lastOrder: order.createdAt,
      });
    }

    const customer = customers.get(key);

    customer.orders += 1;
    customer.spend += order.subtotalPence;

    if (order.createdAt > customer.lastOrder) {
      customer.lastOrder = order.createdAt;
    }
  }

  return Array.from(customers.values()).sort(
    (a, b) => b.spend - a.spend
  );
}

export async function updateOrderStatus(id: number, status: OrderStatus) {
  await ensureDatabase();
  const rows = await db.update(orders).set({ status, updatedAt: new Date() }).where(eq(orders.id, id)).returning();
  const [view] = await withItems(rows);
  return view ?? null;
}
export async function getCustomerCount() {
  await ensureDatabase();

  const rows = await db.select().from(orders);

  const uniqueCustomers = new Set(
    rows.map((o) => o.phone)
  );

  return uniqueCustomers.size;
}
export async function getGloriaFoodCustomers() {  
  try {
    return await db
      .select()
      .from(gloriaFoodCustomers);
  } catch (error) {
    console.error("GloriaFood query error:", error);
    return [];
    
  }
}


export async function getCombinedCustomerStats() {
  const liveCustomers = await getCustomerStats();

  let gloriaCustomers: any[] = [];

  try {
    gloriaCustomers = await getGloriaFoodCustomers();
  } catch {
    gloriaCustomers = [];
  }
  const combined = new Map();

  // Add GloriaFood customers first
  for (const customer of gloriaCustomers) {
    const phone = normalisePhone(customer.phone ?? "");

    combined.set(phone, {
      name: `${customer.firstName ?? ""} ${customer.lastName ?? ""}`.trim(),
      phone,
      email: customer.email,
      orders: customer.totalOrders ?? 0,
      spend: Number(customer.totalSpent ?? 0) * 100,
      lastOrder: customer.lastOrderDate,
      source: "gloriafood",
    });
  }

  // Merge live customers
  for (const customer of liveCustomers) {
    const phone = normalisePhone(customer.phone);

    if (combined.has(phone)) {
      const existing = combined.get(phone);

      existing.orders += customer.orders;
      existing.spend += customer.spend;
    } else {
      combined.set(phone, customer);
    }
  }

  return Array.from(combined.values()).sort(
    (a, b) => b.spend - a.spend
  );
}
export async function getCustomerByPhone(phone: string) {
  const customers = await getCombinedCustomerStats();

  return customers.find(
    (customer) => customer.phone === phone
  );
}
export async function getCustomerById(id: number) {
const customers = await getCombinedCustomerStats();

return customers.find(
  (customer) => customer.id === id
);
}
export async function getCustomers() {
  await ensureDatabase();
  await ensureCustomersTable();
  return withDatabaseError(() => db.select().from(customers));
}

export async function findCustomerByPhone(phone: string) {
  await ensureCustomersTable();
  const results = await withDatabaseError(() =>
    db
      .select()
      .from(customers)
      .where(
        or(
          eq(customers.phone, phone),
          eq(customers.phone, phone.replace(/^0/, "44")),
          eq(customers.phone, phone.replace(/^0/, "+44")),
        ),
      )
      .limit(1),
  );

  return results[0] ?? null;
}
export async function getRevenue(period: string) {
  const rows = await db
    .select()
    .from(orders);

  const now = new Date();

  const filtered = rows.filter((order) => {
    const date = new Date(order.createdAt);

    switch (period) {
      case "month":
        return (
          date.getMonth() === now.getMonth() &&
          date.getFullYear() === now.getFullYear()
        );

      case "lastMonth":
  return false;

      case "year":
        return date.getFullYear() === now.getFullYear();

      default:
        return true;
    }
  });

 const total =
  filtered.reduce(
    (sum, order) => sum + order.subtotalPence,
    0
  ) / 100;

return total;}
