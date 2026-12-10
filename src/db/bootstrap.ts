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
  // One-time cleanup: strip legacy " +£1.00" suffix from choice names (price is stored separately, display adds it)
  try {
    await pool.query(`UPDATE option_choices SET name = regexp_replace(name, '\\s*\\+£[\\d.]+.*$', '') WHERE name ~ '\\+£'`);
  } catch {}
  await ensureCustomersTable();
  try { await ensureAllergensColumn(); } catch {}
  await ensureBusinessTables();
  await ensureVisitsTable();
  await ensureOffersTable();
}

async function ensureSetLunchCategory() {
  try {
    // Express Lunch per printed menu — Tue–Sat 12:00–15:00.
    // Tiered by protein, upgrades for rice / fried egg and +£1 for Pad Grapow.
    type LunchItem = { name: string; description: string; price: number; dietary?: string[]; allergens?: string[] };
    const LUNCH_ITEMS: LunchItem[] = [
      { name: "Green Curry", description: "Aromatic creamy spicy and slightly sweet, fine bean, bamboo shoot, red peppers, fresh basil. (HOT)", price: 995, dietary: ["spicy"] },
      { name: "Red Curry", description: "A little spicier and smokier, courgette, bamboo shoot, fine bean, fresh basil. (SPICY)", price: 995, dietary: ["spicy"] },
      { name: "Sweet and Sour", description: "Colourful tangy and slightly sweet, pineapple, onion, carrot, red peppers.", price: 995 },
      { name: "Pad Grapow", description: "Classic Thai dish, crushed fresh chilli, garlic, fine bean, red chilli, holy basil.", price: 995, dietary: ["spicy"] },
      { name: "Pad Khing", description: "Slightly spicy from fresh ginger and perfectly balanced with savoury sweet note, ginger, mushroom, carrots, spring onions.", price: 995 },
      { name: "Cashew Nut", description: "Stir fried roasted chilli paste, carrot, mushroom, red peppers, onion.", price: 995, dietary: ["nuts"], allergens: ["nuts"] },
      { name: "Pad Kratiem Prik Thai", description: "A classic Thai stir-fry bursting with garlic and pepper flavour, onion, spring onion, topped with fried garlic.", price: 995 },
      { name: "Pad Pak", description: "A delicious and healthy vegetable stir-fry, carrot, mushroom, baby corn, asparagus, tofu, pak choi. Topped with fried garlic.", price: 995, dietary: ["vegetarian"] },
      // Served with steamed rice (+£1 for coconut / egg fried) applies to above 8; below are noodle / rice dishes
      { name: "Pad Thai", description: "Stir-fried rice noodle with egg, chives, beansprout, topped with crushed peanuts, chilli flakes and a lime wedge.", price: 995, dietary: ["nuts"], allergens: ["nuts"] },
      { name: "Pad Si-Ew", description: "Stir-fried flat thick rice noodles, egg, onion, beansprout, spring onion, carrot.", price: 995 },
      { name: "Pad Kee Mao", description: "Drunken fried noodles with a very spicy flavour and aromatic herbs, egg, garlic, fresh chilli, various vegetables. (HOT)", price: 995, dietary: ["spicy"] },
      { name: "Khao Pad", description: "A staple Thai fried rice dish, egg, chopped spring onion, garden pea, savoury seasoning.", price: 995 },
    ];
    const RICE_CHOICES: Array<[string, number]> = [
      ["Steamed Rice", 0],
      ["Coconut Rice", 100],
      ["Egg Fried Rice", 100],
    ];
    const PROTEIN_CHOICES: Array<[string, number]> = [
      ["Vegetable or Tofu", 0],
      ["Chicken", 55],
      ["Beef", 155],
      ["King Prawns", 255],
    ];
    const SPICE_CHOICES: Array<[string, number]> = [
      ["Mild", 0],
      ["Spicy", 0],
      ["Extra Hot", 0],
    ];
    // Free soft drink included — only drinks normally £2.50 / £2.95 are offered as free
    const FREE_DRINK_CHOICES: Array<[string, number]> = [
      ["Coke 330ml", 0],
      ["Diet Coke 330ml", 0],
      ["Fanta Orange 330ml", 0],
      ["Sprite 330ml", 0],
      ["Lipton Lemon Ice Tea 330ml", 0],
      ["R Whites Lemonade 330ml", 0],
      ["Still Water 500ml", 0],
      ["Sparkling Water 500ml", 0],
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
        // Already has Express Lunch dishes — ensure description and missing groups (free drink, Pad Grapow fried egg)
        let needsUpdate = false;
        let newDesc = found.description ?? "";
        const desiredDesc = "Tue–Sat 12:00–15:00 — choose from 12 dishes. Curries & stir-fries served with steamed rice (£1 extra for coconut or egg fried rice). Includes free soft drink (choose from £2.50/£2.95 drinks). Collection only.";
        if (found.name !== "Express Lunch" || found.description?.includes("11:45") || /prawn crackers/i.test(found.description ?? "") || !found.description?.includes("free soft drink") || found.description !== desiredDesc) {
          await db.update(menuCategories).set({ name: "Express Lunch", description: desiredDesc }).where(eq(menuCategories.id, found.id));
          needsUpdate = true;
        }
        // Migration for existing Express Lunch: add free drink + spice groups + fix Pad Grapow
        try {
          const groupsForCat = await db.select().from(optionGroups).where(eq(optionGroups.categoryId, found.id));
          // Ensure Spice Level exists and Free Soft Drink is at sortOrder 4 (so rice 2 and fried egg 3 appear above it)
          const hasSpice = groupsForCat.some((g) => /spice.*level/i.test(g.name));
          if (!hasSpice) {
            const [g] = await db.insert(optionGroups).values({ name: "Spice Level", required: true, maxSelect: 1, sortOrder: 1, categoryId: found.id, itemId: null }).returning({ id: optionGroups.id });
            await db.insert(optionChoices).values(SPICE_CHOICES.map(([nm, p], idx) => ({ groupId: g.id, name: nm, pricePence: p, sortOrder: idx })));
            console.info("[db] added Spice Level group to Express Lunch");
          } else {
            for (const g of groupsForCat) {
              if (/spice.*level/i.test(g.name) && g.sortOrder !== 1) {
                await db.update(optionGroups).set({ sortOrder: 1 }).where(eq(optionGroups.id, g.id));
              }
            }
          }
          for (const g of groupsForCat) {
            if (/free.*drink/i.test(g.name) && g.sortOrder !== 4) {
              await db.update(optionGroups).set({ sortOrder: 4 }).where(eq(optionGroups.id, g.id));
            }
          }
          const hasFreeDrink = groupsForCat.some((g) => /free.*drink/i.test(g.name));
          if (!hasFreeDrink) {
            const [g] = await db.insert(optionGroups).values({ name: "Free Soft Drink", required: true, maxSelect: 1, sortOrder: 4, categoryId: found.id, itemId: null }).returning({ id: optionGroups.id });
            await db.insert(optionChoices).values(FREE_DRINK_CHOICES.map(([nm, p], idx) => ({ groupId: g.id, name: nm, pricePence: p, sortOrder: idx })));
            console.info("[db] added Free Soft Drink group to Express Lunch");
          }
          // Ensure all Rice groups are at sortOrder 2 (after spice at 1)
          for (const item of itemsForCat) {
            const rgs = await db.select().from(optionGroups).where(eq(optionGroups.itemId, item.id));
            for (const g of rgs) {
              if (/^rice$/i.test(g.name) && g.sortOrder !== 2) {
                await db.update(optionGroups).set({ sortOrder: 2 }).where(eq(optionGroups.id, g.id));
              }
            }
          }
          // Fix Pad Grapow: was 1095 (+£1 extra) now 995 with optional fried egg +£1
          const padGrapow = itemsForCat.find((i) => i.name === "Pad Grapow");
          if (padGrapow) {
            if (padGrapow.pricePence !== 995) {
              await db.update(menuItems).set({ pricePence: 995, description: "Classic Thai dish, crushed fresh chilli, garlic, fine bean, red chilli, holy basil." }).where(eq(menuItems.id, padGrapow.id));
            } else if (padGrapow.description?.includes("+£1.00")) {
              await db.update(menuItems).set({ description: "Classic Thai dish, crushed fresh chilli, garlic, fine bean, red chilli, holy basil." }).where(eq(menuItems.id, padGrapow.id));
            }
            const itemGroups = await db.select().from(optionGroups).where(eq(optionGroups.itemId, padGrapow.id));
            const hasEgg = itemGroups.some((g) => /fried egg/i.test(g.name) || itemGroups.some((ig) => false));
            // Check choices for fried egg
            let hasFriedEggChoice = false;
            for (const g of itemGroups) {
              const choices = await db.select().from(optionChoices).where(eq(optionChoices.groupId, g.id));
              if (choices.some((c) => /fried egg/i.test(c.name))) hasFriedEggChoice = true;
            }
            if (!hasFriedEggChoice) {
              const [g] = await db.insert(optionGroups).values({ name: "Add Fried Egg", required: false, maxSelect: 1, sortOrder: 3, itemId: padGrapow.id }).returning({ id: optionGroups.id });
              await db.insert(optionChoices).values([{ groupId: g.id, name: "Add Fried Egg", pricePence: 100, sortOrder: 0 }]);
              console.info("[db] added fried egg option to Pad Grapow");
            }
            // Ensure existing fried egg groups are at sortOrder 3 (above free drink at 4, after rice at 2)
            for (const g of itemGroups) {
              if (/fried egg|extras/i.test(g.name) && g.sortOrder !== 3) {
                await db.update(optionGroups).set({ sortOrder: 3 }).where(eq(optionGroups.id, g.id));
              }
            }
            // Ensure rice groups are at sortOrder 2 (after spice at 1)
            for (const g of itemGroups) {
              if (/^rice$/i.test(g.name) && g.sortOrder !== 2) {
                await db.update(optionGroups).set({ sortOrder: 2 }).where(eq(optionGroups.id, g.id));
              }
            }
            // Also ensure Khao Pad still has fried egg (in case missing)
            const khaoPad = itemsForCat.find((i) => i.name === "Khao Pad");
            if (khaoPad) {
              const kg = await db.select().from(optionGroups).where(eq(optionGroups.itemId, khaoPad.id));
              for (const g of kg) {
                if (/fried egg|extras/i.test(g.name) && g.sortOrder !== 3) {
                  await db.update(optionGroups).set({ sortOrder: 3 }).where(eq(optionGroups.id, g.id));
                }
              }
              let khaoHasEgg = false;
              for (const g of kg) {
                const ch = await db.select().from(optionChoices).where(eq(optionChoices.groupId, g.id));
                if (ch.some((c) => /fried egg/i.test(c.name))) khaoHasEgg = true;
              }
              if (!khaoHasEgg) {
                const [g] = await db.insert(optionGroups).values({ name: "Extras", required: false, maxSelect: 1, sortOrder: 3, itemId: khaoPad.id }).returning({ id: optionGroups.id });
                await db.insert(optionChoices).values([{ groupId: g.id, name: "Add Fried Egg", pricePence: 100, sortOrder: 0 }]);
              }
              // Fix Khao Pad description if still has +£1.00
              if (khaoPad.description?.includes("+£1.00")) {
                await db.update(menuItems).set({ description: "A staple Thai fried rice dish, egg, chopped spring onion, garden pea, savoury seasoning." }).where(eq(menuItems.id, khaoPad.id));
              }
            }
          }
        } catch (e) {
          console.warn("[db] Express Lunch migration failed", e);
        }
        // If we only needed migration but category was otherwise ok, don't recreate — just return after migrations
        if (!needsUpdate) {
          // We already did migrations above; if category needed update we already did, but still return
        }
        // Ensure we return unless we deleted category (which we didn't)
        // Check if free drink was added — we have handled, return
        return;
      }
    }

    const [cat] = await db
      .insert(menuCategories)
      .values({
        name: "Express Lunch",
        description: "Tue–Sat 12:00–15:00 — choose from 12 dishes. Curries & stir-fries served with steamed rice (£1 extra for coconut or egg fried rice). Includes free soft drink (choose from £2.50/£2.95 drinks). Collection only.",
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
    // Spice level — same as main menu (Mild / Spicy / Extra Hot), required
    const [spiceGroup] = await db
      .insert(optionGroups)
      .values({
        name: "Spice Level",
        required: true,
        maxSelect: 1,
        sortOrder: 1,
        categoryId: catId,
        itemId: null,
      })
      .returning({ id: optionGroups.id });
    await db.insert(optionChoices).values(
      SPICE_CHOICES.map(([name, pricePence], i) => ({ groupId: spiceGroup.id, name, pricePence, sortOrder: i })),
    );
    // Category-level free soft drink (included, only £2.50/£2.95 drinks) — sortOrder 4 so rice (2) and fried egg (3) appear above it
    const [drinkGroup] = await db
      .insert(optionGroups)
      .values({
        name: "Free Soft Drink",
        required: true,
        maxSelect: 1,
        sortOrder: 4,
        categoryId: catId,
        itemId: null,
      })
      .returning({ id: optionGroups.id });
    await db.insert(optionChoices).values(
      FREE_DRINK_CHOICES.map(([name, pricePence], i) => ({ groupId: drinkGroup.id, name, pricePence, sortOrder: i })),
    );

    // Insert dishes; rice upgrades as item-level groups for the 8 stir/curry dishes, fried egg for Khao Pad + Pad Grapow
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
          .values({ name: "Rice", required: true, maxSelect: 1, sortOrder: 2, itemId: row.id })
          .returning({ id: optionGroups.id });
        await db.insert(optionChoices).values(
          RICE_CHOICES.map(([nm, p], idx) => ({ groupId: g.id, name: nm, pricePence: p, sortOrder: idx })),
        );
      }
      if (item.name === "Khao Pad" || item.name === "Pad Grapow") {
        const groupName = item.name === "Pad Grapow" ? "Add Fried Egg" : "Extras";
        const [g] = await db
          .insert(optionGroups)
          .values({ name: groupName, required: false, maxSelect: 1, sortOrder: 3, itemId: row.id })
          .returning({ id: optionGroups.id });
        await db.insert(optionChoices).values([{ groupId: g.id, name: "Add Fried Egg", pricePence: 100, sortOrder: 0 }]);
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
