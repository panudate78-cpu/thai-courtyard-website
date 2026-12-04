"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Leaf, Plus, Search, ShoppingBag, X } from "lucide-react";
import { AllergenBadges, DietaryBadges } from "@/components/ui";
import { formatPrice } from "@/lib/format";
import { fromMinutes, getCollectionDays, londonNow, toMinutes, weekdayOf, type SlotConfig, type SlotDay } from "@/lib/hours";
import { hasPriceRange, requiredChoiceHint, startingPrice } from "@/lib/menu-utils";
import { SITE } from "@/lib/site";
import type { MenuCategory, MenuItem } from "@/lib/types";
import { BasketPanel, type CheckoutDetails, type Slot } from "./BasketPanel";
import { ItemDialog } from "./ItemDialog";
import { lineKey, reconcileBasket, type BasketLine, type BasketOption } from "./basket";

const BASKET_KEY = "tc_basket_v1";
const DETAILS_KEY = "tc_customer_v1";
const EMPTY_DETAILS: CheckoutDetails = { name: "", phone: "", email: "", instructions: "", company: "" };

// Set Lunch — Tue–Sat 12:00–15:00, orders from 11:45 for 12:00 pickup
const SET_LUNCH_DAYS = new Set([2, 3, 4, 5, 6]); // Tue=2 .. Sat=6
const SET_LUNCH_ORDER_OPEN = 11 * 60 + 45; // 11:45
const SET_LUNCH_OPEN = 12 * 60;
const SET_LUNCH_CLOSE = 15 * 60;

function isSetLunchCategory(c: MenuCategory): boolean {
  return /set lunch|express lunch/i.test(c.name);
}
function isSetLunchOrderWindowOpen(at: Date = new Date()): boolean {
  const now = londonNow(at);
  const day = weekdayOf(now.date);
  return SET_LUNCH_DAYS.has(day) && now.minutes >= SET_LUNCH_ORDER_OPEN && now.minutes < SET_LUNCH_CLOSE;
}
function isLunchDisplayPriority(at: Date = new Date()): boolean {
  const now = londonNow(at);
  const day = weekdayOf(now.date);
  return SET_LUNCH_DAYS.has(day) && now.minutes >= SET_LUNCH_OPEN && now.minutes < SET_LUNCH_CLOSE;
}
function sortCategoriesByLunchWindow(cats: MenuCategory[], isPriority: boolean): MenuCategory[] {
  if (isPriority) return [...cats].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const lunch = cats.filter(isSetLunchCategory);
  const others = cats.filter((c) => !isSetLunchCategory(c)).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  return [...others, ...lunch];
}
function isSetLunchServiceTime(slot: { date: string; time: string } | null, nowDate: string = londonNow().date): boolean {
  if (!slot || !slot.date || !slot.time) return false;
  const mins = toMinutes(slot.time);
  return mins >= SET_LUNCH_OPEN && mins < SET_LUNCH_CLOSE;
}

type Props = {
  categories: MenuCategory[];
  initialDays: SlotDay[];
  slotConfig: SlotConfig;
  orderingEnabled: boolean;
  pausedMessage: string | null;
  initialItemId: number | null;
};

function ItemCard({ item, quantity, onAdd }: { item: MenuItem; quantity: number; onAdd: () => void }) {
  const hint = item.available ? requiredChoiceHint(item) : "Currently unavailable";
  return (
    <article
      className={`flex flex-col rounded-xl bg-white p-2.5 ring-1 transition sm:p-3 ${
        quantity > 0 ? "shadow-md ring-gold/60" : "ring-teak/10 hover:shadow-md hover:ring-gold/40"
      } ${item.available ? "" : "opacity-60"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-serif text-[13.5px] leading-tight font-semibold text-charcoal sm:text-[14px]">{item.name}</h3>
        <p className="shrink-0 text-xs font-semibold text-teak sm:text-[13px]">
          {hasPriceRange(item) ? <span className="mr-1 text-[10px] font-normal text-charcoal/50">from</span> : null}
          {formatPrice(startingPrice(item))}
        </p>
      </div>
      <DietaryBadges tags={item.dietary} className="mt-1 gap-1" small />
      <AllergenBadges allergens={item.allergens} className="mt-1 gap-1" compact />
      {item.description ? <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-charcoal/60">{item.description}</p> : null}
      <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
        <p className="text-[10px] leading-tight text-charcoal/55">
          {hint}
          {quantity > 0 ? <span className="font-semibold text-gold-deep">{hint ? " · " : ""}{quantity} in basket</span> : null}
        </p>
        <button
          type="button"
          onClick={onAdd}
          disabled={!item.available}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-charcoal px-2.5 py-1 text-[11px] font-semibold text-cream transition hover:bg-teak disabled:cursor-not-allowed disabled:bg-charcoal/30 sm:px-3 sm:py-1.5 sm:text-xs"
          aria-label={`Add ${item.name} to basket`}
        >
          <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          Add
        </button>
      </div>
    </article>
  );
}

export function OrderApp({ categories, initialDays, slotConfig, orderingEnabled, pausedMessage, initialItemId }: Props) {
  const router = useRouter();
  const itemsById = useMemo(() => {
    const map = new Map<number, MenuItem>();
    for (const c of categories) for (const i of c.items) map.set(i.id, i);
    return map;
  }, [categories]);

  const [basket, setBasket] = useState<BasketLine[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [activeCategory, setActiveCategory] = useState<number>(() => {
    const isPri = isLunchDisplayPriority();
    const sorted = sortCategoriesByLunchWindow(categories, isPri);
    return sorted[0]?.id ?? categories[0]?.id ?? 0;
  });
  const [veggieOnly, setVeggieOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [dialogItem, setDialogItem] = useState<MenuItem | null>(() => {
    const item = initialItemId ? itemsById.get(initialItemId) : undefined;
    return item && item.available ? item : null;
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuListRef = useRef<HTMLDivElement>(null);
  const [days, setDays] = useState<SlotDay[]>(initialDays);
  const [nowTick, setNowTick] = useState(() => londonNow().minutes);
  // Computed Set Lunch window (reacts to nowTick every 30s)
  const setLunchWindowOpen = useMemo(() => isSetLunchOrderWindowOpen(), [nowTick]);
  const isLunchPriority = useMemo(() => isLunchDisplayPriority(), [nowTick]);
  const displayCategories = useMemo(() => sortCategoriesByLunchWindow(categories, isLunchPriority), [categories, isLunchPriority]);
  const [slot, setSlot] = useState<Slot>(() => ({ date: initialDays[0]?.date ?? "", time: initialDays[0]?.times[0] ?? "" }));
  const [details, setDetails] = useState<CheckoutDetails>(EMPTY_DETAILS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore basket + returning-customer details.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(BASKET_KEY);
      if (raw) setBasket(reconcileBasket(JSON.parse(raw), itemsById));
      const saved = localStorage.getItem(DETAILS_KEY);
      if (saved) {
        const d = JSON.parse(saved) as Partial<CheckoutDetails>;
        setDetails((prev) => ({ ...prev, name: d.name ?? "", phone: d.phone ?? "", email: d.email ?? "" }));
      }
    } catch {
      /* ignore corrupt storage */
    }
    setHydrated(true);
  }, [itemsById]);

  // Keep selected category valid if menu changes; default to first category (no "All" view).
  useEffect(() => {
    if (!categories.length) return;
    if (!categories.some((c) => c.id === activeCategory)) {
      // Pick first of current display order (Express Lunch first only during lunch window)
      setActiveCategory(displayCategories[0]?.id ?? categories[0].id);
    }
  }, [categories, activeCategory, displayCategories]);

  // When user switches category (e.g. Starters -> Curries) while scrolled at bottom, bring them back to top
  useEffect(() => {
    // Don't scroll on initial mount — only when activeCategory actually changes after hydration
    if (!hydrated) return;
    const el = menuListRef.current;
    if (!el) return;
    // Wait two frames so React has painted the new category's items
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        // sticky header is 64px (top-16) + search + chips ≈ 110-130px; use 145 to clear it with room
        // Measure live header if present for accuracy
        const sticky = document.querySelector(".sticky.top-16") as HTMLElement | null;
        const stickyH = sticky ? sticky.offsetHeight : 0;
        const offset = Math.max(140, stickyH + 16);
        const targetTop = window.scrollY + rect.top - offset;
        // Only scroll if not already comfortably at top; clamp to avoid jump when already there
        if (Math.abs(window.scrollY - targetTop) > 8) {
          window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
        }
      });
    });
  }, [activeCategory, hydrated]);

  // When lunch window ends and Express Lunch is still selected, keep it browsable
  // (user can stay), but new visitors after 15:00 will start on Starters due to initial sort.
  // No auto-switch needed — uncomment below to force switch at 15:00:
  // useEffect(() => {
  //   if (!setLunchWindowOpen && activeCategory && displayCategories.length) {
  //     const cat = categories.find((c) => c.id === activeCategory);
  //     if (cat && isSetLunchCategory(cat)) {
  //       const firstNonLunch = displayCategories.find((c) => !isSetLunchCategory(c));
  //       if (firstNonLunch) setActiveCategory(firstNonLunch.id);
  //     }
  //   }
  // }, [setLunchWindowOpen]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(BASKET_KEY, JSON.stringify(basket));
    } catch {
      /* storage unavailable */
    }
  }, [basket, hydrated]);

  // Tick for Set Lunch window banner (updates without reload)
  useEffect(() => {
    const t = setInterval(() => setNowTick(londonNow().minutes), 30_000);
    return () => clearInterval(t);
  }, []);

  // Keep collection slots fresh while the page is open.
  // Includes 11:45 pre-order window for Express Lunch 12:00 pickup.
  useEffect(() => {
    const computeDays = () => {
      const now = londonNow();
      let ds = getCollectionDays(slotConfig, now);
      // If Express Lunch window is open (11:45+) but 12:00 slot is hidden by lead time, inject it
      const mins = now.minutes;
      const dow = weekdayOf(now.date);
      const isLunchDay = SET_LUNCH_DAYS.has(dow);
      if (isLunchDay && mins >= SET_LUNCH_ORDER_OPEN && mins < SET_LUNCH_CLOSE) {
        const todayIdx = ds.findIndex((d) => d.date === now.date);
        if (todayIdx >= 0 && !ds[todayIdx].times.includes("12:00") && slotConfig.closedDates.includes(now.date) === false) {
          const openMins = 12 * 60;
          // Only add if ordering would allow 12:00 (within lunch service)
          if (openMins >= SET_LUNCH_OPEN && openMins < SET_LUNCH_CLOSE) {
            ds = ds.map((d, idx) => (idx === todayIdx ? { ...d, times: ["12:00", ...d.times].sort() } : d));
          }
        } else if (todayIdx === -1 && mins < 12 * 60 + 30) {
          // Today has no slots yet (lead hid all) but lunch should still be orderable for 12:00
          const todayTimes = getCollectionDays(slotConfig, { date: now.date, minutes: 11 * 60 + 30 } as any)[0]?.times ?? [];
          // Fallback: ensure today appears with 12:00+
          if (!ds.some((d) => d.date === now.date)) {
            const label = now.date === londonNow().date ? "Today" : now.date;
            ds = [{ date: now.date, label, times: ["12:00", "12:15", "12:30", "12:45", "13:00"] }, ...ds].slice(0, slotConfig.maxDaysAhead);
          }
        }
      }
      return ds;
    };
    const update = () => setDays(computeDays());
    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, [slotConfig]);

  useEffect(() => {
    setSlot((prev) => {
      const day = days.find((d) => d.date === prev.date) ?? days[0];
      if (!day) return prev.date || prev.time ? { date: "", time: "" } : prev;
      const time = day.times.includes(prev.time) ? prev.time : day.times[0];
      return prev.date === day.date && prev.time === time ? prev : { date: day.date, time };
    });
  }, [days]);

  useEffect(() => {
    if (!sheetOpen && !dialogItem) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [sheetOpen, dialogItem]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }, []);

  const addToBasket = useCallback(
    (item: MenuItem, options: BasketOption[], quantity: number) => {
      const key = lineKey(item.id, options.map((o) => o.choiceId));
      const unitPricePence = item.pricePence + options.reduce((sum, o) => sum + o.pricePence, 0);
      setBasket((prev) => {
        if (prev.some((l) => l.key === key)) {
          return prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, l.quantity + quantity) } : l));
        }
        return [...prev, { key, itemId: item.id, name: item.name, unitPricePence, quantity, options }];
      });
      setError(null);
      showToast(`${quantity > 1 ? `${quantity} × ` : ""}${item.name} added to your basket`);
    },
    [showToast],
  );

  const closeDialog = useCallback(() => setDialogItem(null), []);

  const handleAdd = (item: MenuItem) => {
    if (!item.available) return;
    if (item.groups.length === 0) addToBasket(item, [], 1);
    else setDialogItem(item);
  };

  const setQuantity = (key: string, quantity: number) =>
    setBasket((prev) =>
      quantity <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, quantity) } : l)),
    );
  const removeLine = (key: string) => setBasket((prev) => prev.filter((l) => l.key !== key));

  const subtotal = basket.reduce((sum, l) => sum + l.unitPricePence * l.quantity, 0);
  const count = basket.reduce((sum, l) => sum + l.quantity, 0);
  const quantityByItem = useMemo(() => {
    const map = new Map<number, number>();
    for (const l of basket) map.set(l.itemId, (map.get(l.itemId) ?? 0) + l.quantity);
    return map;
  }, [basket]);

  const q = query.trim().toLowerCase();
  // Without the "All dishes" tab the left pane is one category at a time; when searching,
  // show matches across all categories so search still feels global.
  // After 15:00 Express Lunch moves to end (not first), back to first at 12:00 next lunch day
  const baseCategories = q ? displayCategories : displayCategories.filter((c) => c.id === activeCategory);
  const visibleCategories = baseCategories
    .map((c) => ({
      ...c,
      items: c.items.filter(
        (i) =>
          (!veggieOnly || i.dietary.some((d) => d === "vegetarian" || d === "vegan" || d === "veg_option")) &&
          (!q || i.name.toLowerCase().includes(q) || (i.description ?? "").toLowerCase().includes(q)),
      ),
    }))
    .filter((c) => c.items.length > 0);

  async function submitOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!basket.length) {
      setError("Your basket is empty — add a dish to get started.");
      return;
    }
    // Collection slots are not critical per owner — allow orders until 21:00 even if no slot picked (e.g. close to 9pm)
    // If no slot selected (e.g. days empty near close), default to next available or now+lead
    let effectiveSlot = slot;
    if (!slot.date || !slot.time) {
      if (days.length && days[0]?.times[0]) {
        effectiveSlot = { date: days[0].date, time: days[0].times[0] };
        // Update UI to reflect auto-picked slot
        setSlot(effectiveSlot);
      } else {
        // No slots at all (e.g. lead pushes today beyond 21:00, and tomorrow closed Sun/Mon) — use now + lead (30 min default) rounded to interval
        const now = londonNow();
        const lead = slotConfig.leadTimeMinutes ?? 30;
        const interval = Math.min(60, Math.max(5, slotConfig.slotIntervalMinutes ?? 15));
        let mins = now.minutes + lead;
        mins = Math.ceil(mins / interval) * interval;
        // Keep same date even if slightly past close (orders allowed until 21:00, collection may be 30 min after)
        effectiveSlot = { date: now.date, time: fromMinutes(mins % (24 * 60)) };
        // Handle overflow past midnight (unlikely with 30 min before 21:00)
        if (mins >= 24 * 60) {
          const nextDate = (() => { const d = new Date(now.date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0,10); })();
          effectiveSlot = { date: nextDate, time: fromMinutes(mins - 24 * 60) };
        }
      }
    }
    // Use effectiveSlot for rest of submission
    const submitSlot = effectiveSlot;
    const hasSetLunch = basket.some(l => {
      const item = itemsById.get(l.itemId);
      if (!item) return false;
      const cat = categories.find(c => c.id === item.categoryId);
      return cat ? isSetLunchCategory(cat) : false;
    });
    if (hasSetLunch && !isSetLunchServiceTime(submitSlot)) {
      setError("Set Lunch is only for collection between 12:00 and 15:00 (Tue–Sat). Please choose a lunchtime slot or remove Set Lunch items.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: basket.map((l) => ({ itemId: l.itemId, quantity: l.quantity, choiceIds: l.options.map((o) => o.choiceId) })),
          collectionDate: submitSlot.date,
          collectionTime: submitSlot.time,
          name: details.name,
          phone: details.phone,
          email: details.email,
          instructions: details.instructions,
          company: details.company,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { publicId?: string; error?: string };
      if (!res.ok || !data.publicId) {
        throw new Error(data.error || "Sorry, we couldn't place your order. Please try again or call us.");
      }
      try {
        localStorage.setItem(DETAILS_KEY, JSON.stringify({ name: details.name, phone: details.phone, email: details.email }));
        localStorage.removeItem(BASKET_KEY);
      } catch {
        /* ignore */
      }
      router.push(`/order/confirmation/${data.publicId}`);
      setBasket([]);
    } catch (err) {
      setDays(getCollectionDays(slotConfig));
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  const hasExpressLunchInBasket = useMemo(() => {
    return basket.some((l) => {
      const item = itemsById.get(l.itemId);
      if (!item) return false;
      const cat = categories.find((c) => c.id === item.categoryId);
      return cat ? isSetLunchCategory(cat) : false;
    });
  }, [basket, itemsById, categories]);

  const filteredDays = useMemo(() => {
    if (!hasExpressLunchInBasket) return days;
    // Express Lunch only 12:00-14:45 service
    return days
      .map((d) => ({ ...d, times: d.times.filter((t) => { const m = toMinutes(t); return m >= SET_LUNCH_OPEN && m < SET_LUNCH_CLOSE; }) }))
      .filter((d) => d.times.length > 0);
  }, [days, hasExpressLunchInBasket]);

  // Keep slot valid when filtering to lunch-only days
  useEffect(() => {
    if (!hasExpressLunchInBasket) return;
    setSlot((prev) => {
      if (!prev.date || !prev.time) return prev;
      const m = toMinutes(prev.time);
      if (m >= SET_LUNCH_OPEN && m < SET_LUNCH_CLOSE && filteredDays.some((d) => d.date === prev.date && d.times.includes(prev.time))) return prev;
      const fallback = filteredDays[0];
      return fallback ? { date: fallback.date, time: fallback.times[0] } : prev;
    });
  }, [hasExpressLunchInBasket, filteredDays]);

  const panelProps = {
    basket,
    subtotal,
    count,
    onQuantity: setQuantity,
    onRemove: removeLine,
    days: filteredDays,
    slot,
    onSlot: setSlot,
    details,
    onDetails: (patch: Partial<CheckoutDetails>) => setDetails((d) => ({ ...d, ...patch })),
    orderingEnabled,
    pausedMessage,
    submitting,
    error,
    onSubmit: submitOrder,
  };

  return (
    <div className="container-x grid gap-4 pt-2 pb-32 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:pb-16 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        <div className="sticky top-16 z-20 -mx-4 border-b border-sand bg-cream/95 px-4 pt-2.5 pb-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:top-20 lg:mx-0 lg:px-0">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-charcoal/40" aria-hidden="true" />
            <label htmlFor="menu-search" className="sr-only">
              Search the menu
            </label>
            <input
              id="menu-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dishes, e.g. Pad Thai"
              className="block w-full rounded-full border border-sand bg-white py-2 pr-4 pl-10 text-sm shadow-sm placeholder:text-charcoal/40 focus:border-gold focus:ring-2 focus:ring-gold/30 focus:outline-none sm:py-2"
            />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
            {displayCategories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveCategory(c.id)}
                aria-pressed={activeCategory === c.id}
                className={`chip ${activeCategory === c.id ? "chip-active" : ""}`}
              >
                {c.name}{isSetLunchCategory(c) ? " · 12–3" : ""}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setVeggieOnly((v) => !v)}
              aria-pressed={veggieOnly}
              className={`chip ${veggieOnly ? "chip-active" : ""}`}
            >
              <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
              Vegetarian options
            </button>
          </div>
        </div>

        {!orderingEnabled ? (
          <div role="alert" className="mt-6 rounded-2xl border border-chili/30 bg-chili/5 p-4 text-sm text-chili">
            <strong className="font-semibold">Online ordering is paused.</strong>{" "}
            {pausedMessage || `Please call us on ${SITE.phoneDisplay} to place an order.`}
          </div>
        ) : null}

                {setLunchWindowOpen ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
            <Clock className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span><strong>Express Lunch</strong> — Tue–Sat 12:00–15:00. Tiers: Veg/Tofu £9.95 · Chicken £10.50 · Beef £11.50 · King Prawns £12.50. +£1 for coconut/egg fried rice · Add fried egg +£1 (Khao Pad / Pad Grapow) · Free soft drink (≤£2.95)</span>
          </div>
        ) : null}

        <div ref={menuListRef} className="scroll-mt-36" id="order-menu-list">
        {visibleCategories.length === 0 ? (
          <div className="py-20 text-center text-charcoal/65">
            <p>No dishes match your search.</p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveCategory(categories[0]?.id ?? 0);
                setVeggieOnly(false);
              }}
              className="mt-3 font-semibold text-teak underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          visibleCategories.map((category) => (
            <section key={category.id} aria-labelledby={`order-cat-${category.id}`} className="mt-4 sm:mt-5">
              <div className="mb-2 border-b border-sand pb-1.5 sm:mb-2.5 sm:pb-2">
                <h2 id={`order-cat-${category.id}`} className="font-serif text-xl font-semibold sm:text-[22px]">
                  {category.name}
                </h2>
                {category.description ? <p className="mt-0.5 text-[11px] leading-snug text-charcoal/60 sm:text-xs">{category.description}</p> : null}
              </div>
              <div className="grid gap-2 sm:gap-2.5 sm:grid-cols-2">
                {category.items.map((item) => (
                  <ItemCard key={item.id} item={item} quantity={quantityByItem.get(item.id) ?? 0} onAdd={() => handleAdd(item)} />
                ))}
              </div>
            </section>
          ))
        )}
        </div>
      </div>

      <aside className="hidden lg:block" aria-label="Your basket">
        <div className="sticky top-24 mt-4 rounded-3xl bg-white shadow-xl ring-1 shadow-teak/5 ring-teak/10">
          <BasketPanel {...panelProps} idPrefix="desktop" showTitle />
        </div>
      </aside>

      {/* Mobile basket bar */}
      {hydrated && !sheetOpen ? (
        <div className="fixed inset-x-0 bottom-0 z-30 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-charcoal px-5 py-4 text-cream shadow-2xl ring-1 ring-gold/30"
          >
            <span className="flex items-center gap-3 font-semibold">
              <span className="relative">
                <ShoppingBag className="h-6 w-6 text-gold-light" aria-hidden="true" />
                {count > 0 ? (
                  <span className="absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-charcoal">
                    {count}
                  </span>
                ) : null}
              </span>
              {count > 0 ? "View basket & checkout" : "Your basket is empty"}
            </span>
            <span className="font-semibold text-gold-light">{formatPrice(subtotal)}</span>
          </button>
        </div>
      ) : null}

      {/* Mobile slide-up basket */}
      {sheetOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-charcoal/60" onClick={() => setSheetOpen(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="basket-sheet-title"
            className="absolute inset-x-0 bottom-0 flex max-h-[94svh] animate-slide-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-sand px-5 py-4">
              <h2 id="basket-sheet-title" className="font-serif text-2xl font-semibold">
                Your collection order
              </h2>
              <button
                type="button"
                autoFocus
                onClick={() => setSheetOpen(false)}
                className="grid h-10 w-10 place-items-center rounded-full bg-cream-dark"
                aria-label="Close basket"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto overscroll-contain">
              <BasketPanel {...panelProps} idPrefix="mobile" />
            </div>
          </div>
        </div>
      ) : null}

      {dialogItem ? (
        <ItemDialog
          key={dialogItem.id}
          item={dialogItem}
          onClose={closeDialog}
          onAdd={(options, quantity) => {
            addToBasket(dialogItem, options, quantity);
            setDialogItem(null);
          }}
        />
      ) : null}

      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 lg:bottom-8">
        {toast ? (
          <p className="flex animate-rise items-center gap-2 rounded-full bg-charcoal px-5 py-3 text-sm font-medium text-cream shadow-xl ring-1 ring-gold/30">
            <Check className="h-4 w-4 text-gold-light" aria-hidden="true" />
            {toast}
          </p>
        ) : null}
      </div>
    </div>
  );
}
