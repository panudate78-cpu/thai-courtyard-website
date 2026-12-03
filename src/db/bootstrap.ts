import { count, eq, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { ensureBusinessTables } from "./business-migration";
import { ensureCustomersTable } from "./ensure-customers";
import { ensureVisitsTable } from "./visits-migration";
import { ensureAllergensColumn } from "./ensure-allergens";
import { ensureOffersTable } from "./offers-migration";
import { MIGRATION_STATEMENTS } from "./migration-sql";
import { menuCategories, menuItems, optionChoices, optionGroups, siteSettings } from "./schema";
import { SEED_MENU, type SeedGroup } from "./seed-data";

const TABLES = [
  "menu_categories",
  "menu_items",
  "option_groups",
  "option_choices",
  "orders",
  "order_items",
  "bookings",
  "contact_messages",
  "site_settings",
];

// "already exists" style errors are safe to ignore when re-applying the schema.
const IGNORABLE_CODES = new Set(["42P07", "42710", "42701", "42P06", "42P16", "23505"]);

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const globalForBootstrap = globalThis as typeof globalThis & { __thaiCourtyardDbReady?: Promise<void> };

/**
 * Makes sure the schema exists and the menu is seeded. Runs once per server process.
 * (`npx drizzle-kit push` produces the same schema; this is a safety net for fresh databases.)
 */
export function ensureDatabase(): Promise<void> {
  if (!globalForBootstrap.__thaiCourtyardDbReady) {
    globalForBootstrap.__thaiCourtyardDbReady = bootstrap().catch((error) => {
      globalForBootstrap.__thaiCourtyardDbReady = undefined;
      throw error;
    });
  }
  return globalForBootstrap.__thaiCourtyardDbReady;
}

async function bootstrap() {
  const { rows } = await pool.query<{ name: string | null }>(
    "select to_regclass('public.' || t)::text as name from unnest($1::text[]) as t",
    [TABLES],
  );
  if (rows.some((r) => !r.name)) {
    for (const statement of MIGRATION_STATEMENTS) {
      try {
        await pool.query(statement);
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (!code || !IGNORABLE_CODES.has(code)) throw error;
      }
    }
  }
  await db.insert(siteSettings).values({ id: 1 }).onConflictDoNothing();
  await seedMenuIfEmpty();
  await ensureSetLunchCategory();
  await ensureCustomersTable();
  try { await ensureAllergensColumn(); } catch {}
  await ensureBusinessTables();
  await ensureVisitsTable();
  await ensureOffersTable();
}

async function ensureSetLunchCategory() {
  try {
    // Express Lunch per printed menu — Tue–Sat 12:00–15:00, orders from 11:45 for 12:00 pickup.
    // Tiered by protein, upgrades for rice / fried egg and +£1 for Pad Grapow.
    type LunchItem = { name: string; description: string; price: number; dietary?: string[]; allergens?: string[] };
    const LUNCH_ITEMS: LunchItem[] = [
      { name: "Green Curry", description: "Aromatic creamy spicy and slightly sweet, fine bean, bamboo shoot, red peppers, fresh basil. (HOT)", price: 995, dietary: ["spicy"] },
      { name: "Red Curry", description: "A little spicier and smokier, courgette, bamboo shoot, fine bean, fresh basil. (SPICY)", price: 995, dietary: ["spicy"] },
      { name: "Sweet and Sour", description: "Colourful tangy and slightly sweet, pineapple, onion, carrot, red peppers.", price: 995 },
      { name: "Pad Grapow", description: "Classic Thai dish, crushed fresh chilli, garlic, fine bean, red chilli, holy basil. +£1.00", price: 1095, dietary: ["spicy"] },
      { name: "Pad Khing", description: "Slightly spicy from fresh ginger and perfectly balanced with savoury sweet note, ginger, mushroom, carrots, spring onions.", price: 995 },
      { name: "Cashew Nut", description: "Stir fried roasted chilli paste, carrot, mushroom, red peppers, onion.", price: 995, dietary: ["nuts"], allergens: ["nuts"] },
      { name: "Pad Kratiem Prik Thai", description: "A classic Thai stir-fry bursting with garlic and pepper flavour, onion, spring onion, topped with fried garlic.", price: 995 },
      { name: "Pad Pak", description: "A delicious and healthy vegetable stir-fry, carrot, mushroom, baby corn, asparagus, tofu, pak choi. Topped with fried garlic.", price: 995, dietary: ["vegetarian"] },
      // Served with steamed rice (+£1 for coconut / egg fried) applies to above 8; below are noodle / rice dishes
      { name: "Pad Thai", description: "Stir-fried rice noodle with egg, chives, beansprout, topped with crushed peanuts, chilli flakes and a lime wedge.", price: 995, dietary: ["nuts"], allergens: ["nuts"] },
      { name: "Pad Si-Ew", description: "Stir-fried flat thick rice noodles, egg, onion, beansprout, spring onion, carrot.", price: 995 },
      { name: "Pad Kee Mao", description: "Drunken fried noodles with a very spicy flavour and aromatic herbs, egg, garlic, fresh chilli, various vegetables. (HOT)", price: 995, dietary: ["spicy"] },
      { name: "Khao Pad", description: "A staple Thai fried rice dish, egg, chopped spring onion, garden pea, savoury seasoning. Perfect with fried egg +£1.00", price: 995 },
    ];
    const RICE_CHOICES: Array<[string, number]> = [
      ["Steamed Rice", 0],
      ["Coconut Rice +£1.00", 100],
      ["Egg Fried Rice +£1.00", 100],
    ];
    const PROTEIN_CHOICES: Array<[string, number]> = [
      ["Vegetable or Tofu", 0],
      ["Chicken", 55],
      ["Beef", 155],
      ["King Prawns", 255],
    ];

    const existing = await db.select().from(menuCategories);
    const found = existing.find((c) => /set lunch|express lunch/i.test(c.name));
    if (found) {
      // Migrate old placeholder "Set Lunch — Vegetable/Tofu" (3 items) to full Express Lunch
      const itemsForCat = await db.select().from(menuItems).where(eq(menuItems.categoryId, found.id));
      const isOldPlaceholder = itemsForCat.length === 3 && itemsForCat.every((i) => i.name.startsWith("Set Lunch —"));
      const isOldPriceOnly = itemsForCat.length <= 3 && !itemsForCat.some((i) => i.name === "Green Curry");
      if (isOldPlaceholder || isOldPriceOnly) {
        // Delete old category (cascade deletes items + option groups/choices)
        await db.delete(menuCategories).where(eq(menuCategories.id, found.id));
        console.info("[db] removed old Set Lunch placeholder, recreating Express Lunch");
      } else {
        // Already has Express Lunch dishes — keep as is, just ensure visibility/description
        if (found.name !== "Express Lunch" || !found.description?.includes("11:45")) {
          await db.update(menuCategories).set({
            name: "Express Lunch",
            description: "Tue–Sat 12:00–15:00, orders from 11:45 for 12:00 pickup — choose from 12 dishes. Curries & stir-fries served with steamed rice (£1 extra for coconut or egg fried rice). All dishes with prawn crackers (2 pcs) + soft drink. Collection only.",
          }).where(eq(menuCategories.id, found.id));
        }
        return;
      }
    }

    const [cat] = await db
      .insert(menuCategories)
      .values({
        name: "Express Lunch",
        description: "Tue–Sat 12:00–15:00, orders from 11:45 for 12:00 pickup — choose from 12 dishes. Curries & stir-fries served with steamed rice (£1 extra for coconut or egg fried rice). All dishes with prawn crackers (2 pcs) + soft drink. Collection only.",
        sortOrder: -1,
      })
      .returning({ id: menuCategories.id });
    const catId = cat.id;

    // Category-level protein tier — applies to every dish in Express Lunch
    const [proteinGroup] = await db
      .insert(optionGroups)
      .values({
        name: "Choice of",
        required: true,
        maxSelect: 1,
        sortOrder: 0,
        categoryId: catId,
        itemId: null,
      })
      .returning({ id: optionGroups.id });
    await db.insert(optionChoices).values(
      PROTEIN_CHOICES.map(([name, pricePence], i) => ({ groupId: proteinGroup.id, name, pricePence, sortOrder: i })),
    );

    // Insert dishes; rice upgrades as item-level groups for the 8 stir/curry dishes, fried egg for Khao Pad
    const riceDishNames = new Set(["Green Curry", "Red Curry", "Sweet and Sour", "Pad Grapow", "Pad Khing", "Cashew Nut", "Pad Kratiem Prik Thai", "Pad Pak"]);
    for (const [i, item] of LUNCH_ITEMS.entries()) {
      const [row] = await db
        .insert(menuItems)
        .values({
          categoryId: catId,
          name: item.name,
          description: item.description,
          pricePence: item.price,
          dietary: item.dietary ?? [],
          allergens: item.allergens ?? [],
          sortOrder: i,
        })
        .returning({ id: menuItems.id });

      if (riceDishNames.has(item.name)) {
        const [g] = await db
          .insert(optionGroups)
          .values({ name: "Rice", required: true, maxSelect: 1, sortOrder: 0, itemId: row.id })
          .returning({ id: optionGroups.id });
        await db.insert(optionChoices).values(
          RICE_CHOICES.map(([nm, p], idx) => ({ groupId: g.id, name: nm, pricePence: p, sortOrder: idx })),
        );
      }
      if (item.name === "Khao Pad") {
        const [g] = await db
          .insert(optionGroups)
          .values({ name: "Extras", required: false, maxSelect: 1, sortOrder: 1, itemId: row.id })
          .returning({ id: optionGroups.id });
        await db.insert(optionChoices).values([{ groupId: g.id, name: "Add Fried Egg +£1.00", pricePence: 100, sortOrder: 0 }]);
      }
    }
  } catch (e) {
    console.warn("[db] ensureSetLunchCategory failed", e);
  }
}

async function insertGroups(tx: Tx, groups: SeedGroup[], owner: { categoryId?: number; itemId?: number }) {
  for (const [index, group] of groups.entries()) {
    const [row] = await tx
      .insert(optionGroups)
      .values({
        name: group.name,
        required: group.required,
        maxSelect: group.maxSelect,
        sortOrder: index,
        categoryId: owner.categoryId ?? null,
        itemId: owner.itemId ?? null,
      })
      .returning({ id: optionGroups.id });
    await tx
      .insert(optionChoices)
      .values(group.choices.map(([name, pricePence], i) => ({ groupId: row.id, name, pricePence, sortOrder: i })));
  }
}

async function seedMenuIfEmpty() {
  const [{ value }] = await db.select({ value: count() }).from(menuCategories);
  if (value > 0) return;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7240012026)`);
    const [{ value: existing }] = await tx.select({ value: count() }).from(menuCategories);
    if (existing > 0) return;
    for (const [catIndex, category] of SEED_MENU.entries()) {
      const [cat] = await tx
        .insert(menuCategories)
        .values({ name: category.name, description: category.description ?? null, sortOrder: catIndex })
        .returning({ id: menuCategories.id });
      if (category.groups) await insertGroups(tx, category.groups, { categoryId: cat.id });
      for (const [itemIndex, item] of category.items.entries()) {
        const [row] = await tx
          .insert(menuItems)
          .values({
            categoryId: cat.id,
            name: item.name,
            description: item.description ?? null,
            pricePence: item.price,
            dietary: item.dietary ?? [],
            featured: item.featured ?? false,
            sortOrder: itemIndex,
          })
          .returning({ id: menuItems.id });
        if (item.groups) await insertGroups(tx, item.groups, { itemId: row.id });
      }
    }
  });
}
