"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Copy, ExternalLink, Loader2, MessageCircle, Share2, Sparkles, Upload, Wand2, AlertTriangle } from "lucide-react";
import { SITE } from "@/lib/site";

// House fallback so link posts never render as the blank white card in the screenshot.
const DEFAULT_FB_IMAGE = "/images/hero-spread.jpg";

// Minimal dish shape passed from server
export type SocialDish = {
  id: number;
  name: string;
  description: string | null;
  pricePence: number;
  categoryName: string;
  imageSrc: string | null;
};

export type SocialOffer = {
  id: number;
  title: string;
  description: string;
  ctaText: string;
  ctaLink: string;
  status: string;
};

type TemplateId = "dish" | "collection" | "weekend" | "review" | "hours" | "offer" | "express";

type Cta = "order" | "book" | "both" | "review";

const TEMPLATES: { id: TemplateId; label: string; desc: string; needsDish: boolean }[] = [
  { id: "dish", label: "Dish spotlight", desc: "Showcase one dish — great for Pad Thai, Massaman, etc.", needsDish: true },
  { id: "express", label: "Express Lunch", desc: "Tue–Sat 12–15 • £9.95–£11.50 • curry + crackers + drink", needsDish: false },
  { id: "collection", label: "Order for collection", desc: "Tonight’s collection push — ready in ~20 mins", needsDish: false },
  { id: "weekend", label: "Weekend in Molesey", desc: "Weekend family & friends — East Molesey", needsDish: false },
  { id: "review", label: "Word of mouth", desc: "Ask for Google review / WhatsApp share", needsDish: false },
  { id: "hours", label: "We’re open", desc: "Tue–Sat 12–21 reminder", needsDish: false },
  { id: "offer", label: "Offer / Special", desc: "Use an active Offer or a custom line", needsDish: false },
];

function formatPrice(pence: number) {
  return `£${(pence / 100).toFixed(2)}`;
}

function dishHashtag(name: string) {
  return "#" + name.replace(/[^a-zA-Z0-9]/g, "");
}

function coreHashtags(dish?: SocialDish) {
  const base = [
    "#ThaiCourtyard",
    "#ThaiCourtyardWestMolesey",
    "#WestMolesey",
    "#HamptonCourt",
    "#ThamesDitton",
    "#SurreyEats",
    "#ThaiFood",
    "#SupportLocal",
  ];
  if (dish) {
    const d = dishHashtag(dish.name);
    if (!base.includes(d) && d.length > 2 && d.length < 20) base.splice(2, 0, d);
  }
  return base;
}

function orderLink(platform: "instagram" | "facebook") {
  if (platform === "facebook") return `${SITE.url}/order`;
  return `thaicourtyardmolesey.co.uk/order  (link in bio)`;
}

function bookLink(platform: "instagram" | "facebook") {
  if (platform === "facebook") return `${SITE.url}/book`;
  return `thaicourtyardmolesey.co.uk/book  (link in bio)`;
}

function addressLine() {
  return `${SITE.addressLine} · ${SITE.phoneDisplay}`;
}

type GenInput = {
  template: TemplateId;
  dish: SocialDish | null;
  offer: SocialOffer | null;
  customLine: string;
  cta: Cta;
  withEmoji: boolean;
  withHashtags: boolean;
};

function buildCopy(input: GenInput, platform: "instagram" | "facebook", variant: 1 | 2 | 3): string {
  const { template, dish, offer, customLine, cta, withEmoji, withHashtags } = input;
  const linkOrder = orderLink(platform);
  const linkBook = bookLink(platform);
  const emoji = withEmoji;
  const hashtags = withHashtags ? `\n\n${coreHashtags(dish ?? undefined).join(" ")}` : "";

  const custom = customLine.trim() ? `\n\n${customLine.trim()}` : "";

  let ctaLine = "";
  if (cta === "order") ctaLine = `${emoji ? "🥢 " : ""}Order for collection → ${linkOrder}`;
  if (cta === "book") ctaLine = `${emoji ? "📅 " : ""}Reserve your table → ${linkBook}`;
  if (cta === "both") ctaLine = `${emoji ? "🥢 " : ""}Order for collection → ${linkOrder}\n${emoji ? "📅 " : ""}Book a table → ${linkBook}`;
  if (cta === "review") ctaLine = `${emoji ? "⭐ " : ""}Enjoyed us? Leave a Google review → ${SITE.googleReviewUrl}`;

  const dishName = dish?.name ?? "Chef’s Special";
  const dishDescRaw = dish?.description ? dish.description : "slow-cooked with fragrant herbs, toasted spices and our family recipe";
  const dishDesc = dishDescRaw.length > 120 ? dishDescRaw.slice(0, 117) + "…" : dishDescRaw;
  const dishPrice = dish ? ` · ${formatPrice(dish.pricePence)}` : "";
  const cat = dish?.categoryName ?? "house favourite";

  const v = variant - 1;

  // Premium, story-led intros
  const intro = {
    dish: [
      `${emoji ? "🇹🇭✨ " : ""}The first bite says a lot.`,
      `${emoji ? "🍜 " : ""}The one regulars order before they’ve sat down —`,
      `${emoji ? "🔥 " : ""}Wok-kissed in East Molesey —`,
    ],
    collection: [
      `${emoji ? "Tonight, let us do the cooking " : "Tonight, let us do the cooking "}—`,
      `${emoji ? "No washing up. Just wok heat. " : "No washing up. Just wok heat. "}`,
      `${emoji ? "Your Thai, ready when you are " : "Your Thai, ready when you are "}—`,
    ],
    weekend: [
      `${emoji ? "🌿 " : ""}Weekend plans around Hampton Court?`,
      `${emoji ? "✨ " : ""}Molesey at the weekend — done right.`,
      `${emoji ? "👨‍👩‍👧‍👦 " : ""}A table for two, a takeaway for four —`,
    ],
    review: [
      `${emoji ? "💛 " : ""}Small restaurant, big word of mouth.`,
      `${emoji ? "🙏 " : ""}If we made your evening —`,
      `${emoji ? "⭐ " : ""}Family-run, community-powered.`,
    ],
    hours: [
      `${emoji ? "🔥 " : ""}Woks on. Door open.`,
      `${emoji ? "📍 " : ""}Find us on Walton Road —`,
      `${emoji ? "🕛 " : ""}Your local Thai, this week:`,
    ],
    offer: [
      `${emoji ? "🎉 " : ""}${offer?.title ?? "A little thank-you from our kitchen"}`,
      `${emoji ? "✨ " : ""}${offer?.title ?? "This week’s little extra"}`,
      `${emoji ? "💫 " : ""}${offer?.title ?? "Not to be missed on Walton Road"}`,
    ],
    express: [
      `${emoji ? "☀️ " : ""}Lunchtime, sorted —`,
      `${emoji ? "🍜 " : ""}A proper lunch, not just a sandwich —`,
      `${emoji ? "⏰ " : ""}12–3, Tue–Sat — your Thai lunch hour`,
    ],
  } as const;

  if (template === "dish" && dish) {
    const bodies = [
      `${intro.dish[v]}\n\n${dishName}${dishPrice}\n${dishDesc}. Our ${cat.toLowerCase()} — balanced, fragrant and cooked to order in our East Molesey kitchen. A perfect start (or the main event).\n\n${ctaLine}\n${emoji ? "📍 " : ""}Thai Courtyard · ${addressLine()} · ${SITE.hoursSummary}${custom}`,
      `${intro.dish[v]} ${dishName}${dishPrice}.\n\n${dishDesc.charAt(0).toUpperCase() + dishDesc.slice(1)}${dishDesc.endsWith(".") ? "" : "."} Finished with fresh herbs, served exactly how our chefs eat it — generous, aromatic and made to be shared.\n\n${ctaLine}\n${emoji ? "📞 " : ""}${SITE.phoneDisplay} · Collection in ~20 mins, pay on collection (cash/card)${custom}`,
      `${dishName} — ${emoji ? "the quiet star of our " + cat.toLowerCase() + " menu " : "the quiet star of our " + cat.toLowerCase() + " menu "}${dishPrice}\n\n${dishDesc} — wok-tossed to order, never pre-made. Regulars have it on repeat, newcomers get it once and understand why.\n\n${ctaLine}\n${emoji ? "📍 " : ""}105 Walton Road, East Molesey KT8 0DR — about 1 mile from Hampton Court Station${custom}`,
    ];
    return bodies[v] + hashtags;
  }

  if (template === "collection") {
    const bodies = [
      `${intro.collection[v]} fresh Thai, cooked to order on Walton Road.\n\nPick your dishes, pick your time — curries, stir-fries, Pad Thai, noodles & chef’s specials. Ready in ~20 mins, handed to you at the door. Pay on collection, cash or card.${custom}\n\n${ctaLine}\n${emoji ? "📍 " : ""}${addressLine()} · ${SITE.hoursSummary}`,
      `${intro.collection[v]} skip the shop, skip the wait.\n\nYour local Thai in Molesey — fragrant, generous and made fresh, not reheated. From Massaman to Pad Kra Pao, we cook when you order.${custom}\n\n${ctaLine}\n${emoji ? "💳 " : ""}Pay on collection · Collection slots every 15 mins`,
      `${intro.collection[v]} wok heat, then straight to your box.\n\nCollection tonight from Thai Courtyard — 105 Walton Road, KT8. Near Hampton Court Palace, Thames Ditton & Esher. Choose your time and we’ll have it ready, steaming.\n\n${ctaLine}\n${emoji ? "🕛 " : ""}${SITE.hoursSummary} · ${custom ? "" : "Free on-street parking when you collect."}${custom}`,
    ];
    return bodies[v] + hashtags;
  }

  if (template === "weekend") {
    const bodies = [
      `${intro.weekend[v]}\n\nLet us host. Thai Courtyard is cosy, family-run and about 1 mile from Hampton Court Station — dine in on Walton Road or order for collection if you’re staying in. BYOB-friendly, flavour-packed, cooked to order.${custom}\n\n${ctaLine}\n${emoji ? "📍 " : ""}${addressLine()} · ${SITE.hoursSummary}`,
      `${intro.weekend[v]}\n\nFrom slow-cooked Massaman to fiery Tom Yum, silk noodles to crisp starters — bring the people you love, we’ll bring the fragrance. Book a table or pre-order for collection.${custom}\n\n${ctaLine}\n${emoji ? "🚗 " : ""}Thames Ditton · Hampton · Esher · Teddington — all a short drive away`,
      `${intro.weekend[v]} we’ve saved your seat — or your takeaway slot.\n\nBushy Park walk then Thai? Hampton Court day then a feast? We’re open ${SITE.hoursSummary.toLowerCase()} for dine-in and collection, pay on collection.${custom}\n\n${ctaLine}`,
    ];
    return bodies[v] + hashtags;
  }

  if (template === "review") {
    const bodies = [
      `${intro.review[v]}\n\nIf you’ve collected or dined with us in East Molesey, a quick Google review goes further than any advert. It helps neighbours find a local, family-run kitchen that cooks everything to order — and it keeps us going while business is quieter.${custom}\n\n${ctaLine}\n${emoji ? "💛 " : ""}Thank you — every word and share truly counts. — The Thai Courtyard family`,
      `${intro.review[v]} a minute of your time makes a real difference.\n\nShare us with a friend in Thames Ditton, Hampton, Esher or Teddington, or tap to leave stars on Google. Your words help our small team stay visible to the community we love to feed.${custom}\n\n${ctaLine}\n${emoji ? "📣 " : ""}Share with a friend → ${SITE.url}`,
      `Loved your night? ${emoji ? "Tell Molesey. " : "Tell Molesey. "}\n\n${intro.review[v]} Your review on Google keeps authentic Thai in KT8 discoverable — and tells our chefs their wok work mattered.${custom}\n\n${ctaLine}\n${emoji ? "⭐ " : ""}We read every single one.`,
    ];
    return bodies[v] + hashtags;
  }

  if (template === "hours") {
    const bodies = [
      `${intro.hours[v]}\n\nWe’re open ${SITE.hoursSummary} on Walton Road — dine in or take away. Fresh Thai, cooked when you order, not before.\n\n${ctaLine}\n${emoji ? "📍 " : ""}${SITE.addressLine} · ${SITE.phoneDisplay}${custom}`,
      `${intro.hours[v]} Tuesday to Saturday, 12:00–21:00.\n\nFrom jasmine rice to jasmine nights — pop in, book ahead, or pre-order for collection. Pay on collection, cash or card.${custom}\n\n${ctaLine}`,
      `${intro.hours[v]}\n\n${SITE.hoursSummary.toLowerCase()} · 105 Walton Road, KT8 0DR — about 1 mile from Hampton Court Station. Your local, family-run Thai, firing the woks daily.${custom}\n\n${ctaLine}\n${emoji ? "📞 " : ""}${SITE.phoneDisplay} for last-minute tables & collections`,
    ];
    return bodies[v] + hashtags;
  }

  if (template === "offer") {
    const title = offer?.title ?? "A little extra from us";
    const desc = offer?.description ?? (customLine ? "" : "Fresh specials, generous portions — something new to try, same family kitchen, same wok heat.");
    const offerCta = offer ? `${offer.ctaText} → ${offer.ctaLink}` : ctaLine;
    const bodies = [
      `${intro.offer[v]}\n\n${title}${desc ? ` — ${desc}` : ""}${custom}\n\n${offer ? offerCta : ctaLine}\n${emoji ? "📍 " : ""}${addressLine()} · ${SITE.hoursSummary}`,
      `${title} — on now at Thai Courtyard ${emoji ? "✨" : ""}\n\n${desc}${custom}\n\n${offer ? offerCta : ctaLine}\n${emoji ? "⏳ " : ""}While it lasts — collection & dine-in.`,
      `${intro.offer[v]}: ${title}\n${desc}${custom}\n\n${offer ? offerCta : ctaLine}\n${emoji ? "💛 " : ""}Family-run in Molesey — thank you for supporting local.`,
    ];
    return bodies[v] + hashtags;
  }

  if (template === "express") {
    const expressLine = `${emoji ? "☀️ " : ""}Express Lunch — Tue–Sat 12:00–15:00 · Dine-in & collection`;
    const menuLine = `${emoji ? "🍛 " : ""}Curry, stir-fry, noodles or rice — with prawn crackers (2 pcs) + soft drink.`;
    const priceLine = `Veg/Tofu £9.95 · Chicken/Pork £10.50 · Beef/King Prawns £11.50`;
    const bodies = [
      `${intro.express[v]}\n\n${expressLine}\n${menuLine}\n${priceLine}\n\nFresh Thai, cooked to order in your lunch hour on Walton Road — light enough for a break, generous enough to keep you going. See menu in store for full details.${custom}\n\n${ctaLine}\n${emoji ? "📍 " : ""}${addressLine()} · Tue–Sat 12–21 (lunch 12–15)`,
      `${intro.express[v]} Express Lunch at Thai Courtyard — 12–3, Tue–Sat.\n\n${menuLine}\n${priceLine} — dine in at 105 Walton Road or order for collection. All freshly cooked, not pre-made. Perfect for your East Molesey lunch break.${custom}\n\n${ctaLine}\n${emoji ? "🕛 " : ""}Tue–Sat 12:00–15:00 · ${SITE.phoneDisplay}`,
      `Your Thai lunch hour — done right ${emoji ? "✨" : ""}\n\n${expressLine}\n${menuLine}\n${priceLine}\n\nSkip the sandwich. Walk in, fire the wok, back at your desk with something fragrant. BYOB for dine-in lunch, pay on collection for takeaway.${custom}\n\n${ctaLine}`,
    ];
    return bodies[v] + hashtags;
  }

  return `${intro.collection[v]}${custom}\n\n${ctaLine}${hashtags}`;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // fallback
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      setCopied(true);
    }
  }
  return (
    <button type="button" onClick={copy} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${copied ? "bg-emerald-600 text-white" : "bg-charcoal text-cream hover:bg-teak-dark"}`}>
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

export function SocialStudio({ dishes, offers }: { dishes: SocialDish[]; offers: SocialOffer[] }) {
  const [template, setTemplate] = useState<TemplateId>("dish");
  const [dishId, setDishId] = useState<number | null>(() => dishes[0]?.id ?? null);
  const [offerId, setOfferId] = useState<number | null>(() => offers[0]?.id ?? null);
  const [customLine, setCustomLine] = useState("");
  const [cta, setCta] = useState<Cta>("order");
  const [withEmoji, setWithEmoji] = useState(true);
  const [withHashtags, setWithHashtags] = useState(true);
  const [publishImage, setPublishImage] = useState<string | null>(null);
  const [dishImageDataUrl, setDishImageDataUrl] = useState<string | null>(null);
  const [dishImageLoading, setDishImageLoading] = useState(false);
  const [publishing, setPublishing] = useState<number | null>(null);
  const [publishMsg, setPublishMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [fbConfig, setFbConfig] = useState<{ configured: boolean; tokenSet: boolean; pageIdSet: boolean; pageIdPreview: string | null; tokenHealthy: boolean | null; tokenError: string | null } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const publishMsgRef = useRef<HTMLDivElement>(null);

  const dish = useMemo(() => dishes.find((d) => d.id === dishId) ?? null, [dishes, dishId]);
  const offer = useMemo(() => offers.find((o) => o.id === offerId) ?? null, [offers, offerId]);

  // Keep dish valid when template changes
  useEffect(() => {
    if (template === "dish" && !dish && dishes[0]) setDishId(dishes[0].id);
    if (template === "offer" && !offer && offers[0]) setOfferId(offers[0].id);
  }, [template, dish, dishes, offer, offers]);

  // Auto-select dish photo when Dish spotlight is active — uses site gallery image if the dish has one
  useEffect(() => {
    if (template !== "dish" || !dish?.imageSrc) {
      setDishImageDataUrl(null);
      setDishImageLoading(false);
      return;
    }
    const src = dish.imageSrc;
    let cancelled = false;
    setDishImageLoading(true);
    (async () => {
      try {
        const res = await fetch(src);
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        const dataUrl: string = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(typeof r.result === "string" ? r.result : "");
          r.onerror = () => reject(new Error("read failed"));
          r.readAsDataURL(blob);
        });
        // If very large (>1.2MB) or huge dimensions, compress via canvas like handleFile does
        if (!cancelled) {
          if (dataUrl.length > 1_200_000 && typeof document !== "undefined") {
            try {
              const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const i = new Image();
                i.onload = () => resolve(i);
                i.onerror = () => reject(new Error("img load failed"));
                i.src = dataUrl;
              });
              const max = 1280;
              let w = img.naturalWidth || img.width;
              let h = img.naturalHeight || img.height;
              if (w > max || h > max) {
                if (w > h) { h = Math.round((h * max) / w); w = max; }
                else { w = Math.round((w * max) / h); h = max; }
                const canvas = document.createElement("canvas");
                canvas.width = w; canvas.height = h;
                const ctx = canvas.getContext("2d");
                if (ctx) {
                  ctx.drawImage(img, 0, 0, w, h);
                  const out = canvas.toDataURL("image/jpeg", 0.82);
                  if (out.length < dataUrl.length) {
                    setDishImageDataUrl(out);
                    return;
                  }
                }
              }
            } catch {}
          }
          setDishImageDataUrl(dataUrl);
        }
      } catch {
        if (!cancelled) setDishImageDataUrl(null);
      } finally {
        if (!cancelled) setDishImageLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [template, dish?.imageSrc]);

  // Config check — warn up front if Facebook isn't wired up
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/admin/social/publish", { credentials: "same-origin" });
        const j = await r.json().catch(() => null) as any;
        if (!cancelled && j && typeof j.configured === "boolean") setFbConfig(j);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  // Scroll banner into view whenever a publish result appears
  useEffect(() => {
    if (publishMsg && publishMsgRef.current) {
      publishMsgRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [publishMsg]);

  const input: GenInput = useMemo(
    () => ({ template, dish: template === "dish" ? dish : null, offer: template === "offer" ? offer : null, customLine, cta, withEmoji, withHashtags }),
    [template, dish, offer, customLine, cta, withEmoji, withHashtags]
  );

  const insta = useMemo(() => [1, 2, 3].map((n) => buildCopy(input, "instagram", n as 1 | 2 | 3)), [input]);
  const facebook = useMemo(() => [1, 2, 3].map((n) => buildCopy(input, "facebook", n as 1 | 2 | 3)), [input]);

  // Effective image — manual upload wins, otherwise auto dish photo (if Dish spotlight has a gallery image)
  const autoDishPreviewSrc = template === "dish" && dish?.imageSrc ? dish.imageSrc : null;
  const effectivePreviewSrc = publishImage ?? autoDishPreviewSrc ?? DEFAULT_FB_IMAGE;
  const effectiveImageDataUrlForPublish = publishImage ?? (template === "dish" ? dishImageDataUrl : null);
  const usingAutoDishImage = !publishImage && !!autoDishPreviewSrc;

  async function compressToDataUrl(file: File): Promise<string> {
    // Fast path for tiny files: just read
    if (file.size < 600 * 1024) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(typeof r.result === "string" ? r.result : "");
        r.onerror = () => reject(new Error("Could not read file"));
        r.readAsDataURL(file);
      });
    }
    // Larger files: resize to ~1280px max, JPEG 0.82 — keeps Vercel body under 4.5MB and speeds upload
    const dataUrl: string = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(typeof r.result === "string" ? r.result : "");
      r.onerror = () => reject(new Error("Could not read file"));
      r.readAsDataURL(file);
    });
    if (typeof document === "undefined") return dataUrl;
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("Image load failed"));
        i.src = dataUrl;
      });
      const max = 1280;
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (w <= max && h <= max && file.size < 1_200_000) return dataUrl;
      if (w > max || h > max) {
        if (w > h) { h = Math.round((h * max) / w); w = max; }
        else { w = Math.round((w * max) / h); h = max; }
      }
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return dataUrl;
      ctx.drawImage(img, 0, 0, w, h);
      const out = canvas.toDataURL("image/jpeg", 0.82);
      // If compression made it larger (tiny PNG etc.), keep original
      return out.length < dataUrl.length ? out : dataUrl;
    } catch {
      return dataUrl;
    }
  }

  async function handleFile(file: File) {
    if (file.size > 8 * 1024 * 1024) {
      setPublishMsg({ type: "error", text: "Image too large — use under 8 MB (your file is " + (file.size / 1024 / 1024).toFixed(1) + " MB)." });
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp", "image/jpg"].includes(file.type)) {
      setPublishMsg({ type: "error", text: "Use PNG, JPEG or WebP." });
      return;
    }
    try {
      const dataUrl = await compressToDataUrl(file);
      if (dataUrl.length > 5_500_000) {
        setPublishMsg({ type: "error", text: "Compressed image is still too large (" + Math.round(dataUrl.length / 1024) + " KB). Try a smaller photo or crop it." });
        return;
      }
      setPublishImage(dataUrl);
      setPublishMsg(null);
    } catch (e) {
      setPublishMsg({ type: "error", text: e instanceof Error ? e.message : "Could not read image." });
    }
  }

  function onPublishImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // reset input so same file can be re-chosen
    e.target.value = "";
    void handleFile(file);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  async function publish(caption: string, idx: number) {
    setPublishing(idx);
    setPublishMsg(null);
    try {
      if (!caption.trim()) throw new Error("Caption is empty.");
      const imageToSend = effectiveImageDataUrlForPublish;
      if (imageToSend && imageToSend.length > 5_500_000) throw new Error("Image is still too large — pick a smaller photo.");
      const res = await fetch("/api/admin/social/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ caption, imageData: imageToSend }),
      });
      const text = await res.text();
      let data: { ok?: boolean; id?: string; error?: string; note?: string; usedDefaultImage?: boolean; via?: string } = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        // Non-JSON (e.g. gateway HTML) — surface raw
        throw new Error(text.slice(0, 500) || `Server returned ${res.status} ${res.statusText}`);
      }
      if (!res.ok || !data.ok) {
        const msg = data.error || `Could not publish (HTTP ${res.status}).`;
        // Surface 401 as session expired with actionable text
        if (res.status === 401) throw new Error(msg + " — please sign in again on /admin/login and retry.");
        throw new Error(msg);
      }
      if (data.usedDefaultImage) {
        setPublishMsg({ type: "ok", text: `Posted to Facebook ✓ #${data.id} with our Thai spread photo (no upload needed) — picture shows instead of that blank white card. Upload a dish photo next time for a custom image. Auto-shared to Instagram if linked.` });
      } else {
        setPublishMsg({ type: "ok", text: data.note ? `Posted to Facebook #${data.id}. ${data.note}` : `Posted to Facebook ✓ #${data.id} — if Auto-share to Instagram is on, it will appear on Instagram too.` });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Publish failed.";
      // Network failure (fetch throws TypeError)
      const friendly = /Failed to fetch|NetworkError|Load failed/i.test(msg) ? "Network error — check your connection and try again. " + msg : msg;
      setPublishMsg({ type: "error", text: friendly });
      console.error("[SocialStudio] publish failed", e);
    } finally {
      setPublishing(null);
    }
  }

  const dishesByCategory = useMemo(() => {
    const map = new Map<string, SocialDish[]>();
    for (const d of dishes) {
      const list = map.get(d.categoryName) ?? [];
      list.push(d);
      map.set(d.categoryName, list);
    }
    return Array.from(map.entries());
  }, [dishes]);

  return (
    <div className="space-y-6">
      {/* Global publish result — sticky so "nothing happens" can never happen; scrolls into view on every publish */}
      {publishMsg ? (
        <div
          ref={publishMsgRef}
          className={`sticky top-2 z-20 flex items-start gap-3 rounded-2xl px-4 py-3 text-sm leading-6 shadow-lg ring-1 backdrop-blur ${publishMsg.type === "ok" ? "bg-emerald-600 text-white ring-emerald-700" : "bg-red-600 text-white ring-red-700"}`}
          role="status"
          aria-live="polite"
        >
          <span className="mt-0.5">{publishMsg.type === "ok" ? <Check className="h-5 w-5 shrink-0" /> : <AlertTriangle className="h-5 w-5 shrink-0" />}</span>
          <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{publishMsg.text}</span>
          <button type="button" onClick={() => setPublishMsg(null)} className="shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold hover:bg-white/30">Dismiss</button>
        </div>
      ) : null}

      {fbConfig && fbConfig.tokenHealthy === false ? (
        <div className="rounded-2xl bg-red-50 p-4 ring-1 ring-red-200">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-red-900">Facebook token has expired — Publish will fail until you refresh it</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-red-800">{fbConfig.tokenError || "Session has expired. The Page token is no longer valid."}</p>
              <div className="mt-3 rounded-xl bg-white p-3 text-xs leading-5 text-zinc-700 ring-1 ring-black/5">
                <p className="font-semibold text-zinc-900">Fix in 2 minutes — get a long-lived Page token (60 days, or permanent with System User)</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5">
                  <li>Open <a href="https://developers.facebook.com/tools/explorer/?method=GET&path=me%3Ffields%3Did%2Cname&version=v21.0" target="_blank" rel="noopener noreferrer" className="font-medium text-[#1877F2] underline">Graph API Explorer</a> → top-right <em>Meta App</em> = your app (<code className="font-mono text-[11px]">1425131170092580</code>) → <em>User or Page</em> = <strong>ThaiCourtyardMolesey</strong> (your <em>Page</em>, not personal profile).</li>
                  <li>Permissions: add <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] ring-1 ring-black/10">pages_manage_posts</code> <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] ring-1 ring-black/10">pages_read_engagement</code> <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] ring-1 ring-black/10">pages_show_list</code> → <em>Generate Access Token</em>.</li>
                  <li>Copy token (starts <code className="font-mono">EAA…</code>). Extend to 60 days: paste at <a href="https://developers.facebook.com/tools/debug/accesstoken/" target="_blank" rel="noopener noreferrer" className="font-medium text-[#1877F2] underline">Access Token Debugger</a> → “Extend” — or call <code className="break-all font-mono text-[11px]">GET https://graph.facebook.com/oauth/access_token?grant_type=fb_exchange_token&amp;client_id=1425131170092580&amp;client_secret=APP_SECRET&amp;fb_exchange_token=SHORT_TOKEN</code> (APP_SECRET from Developers → your app → Settings → Basic).</li>
                  <li>Vercel → Project <em>thai-courtyard-website</em> → Settings → Environment Variables → edit <code className="font-mono">FACEBOOK_PAGE_TOKEN</code> (Production + Preview + Development) → paste long-lived token → Save.</li>
                  <li>Vercel → Deployments → ••• on latest deployment → Redeploy. Then Publish again — will succeed.</li>
                </ol>
                <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs leading-5 text-amber-900 ring-1 ring-amber-200"><strong>Permanent (never expires):</strong> Business Suite → Business Settings → System Users → Add System User (Admin) → Assets → assign Page “ThaiCourtyardMolesey” → Generate Token with <code className="font-mono">pages_manage_posts</code> → use that token in Vercel.</p>
                <p className="mt-2 text-xs text-zinc-500">Current: Page {fbConfig.pageIdSet ? `“${fbConfig.pageIdPreview}” ✓` : "missing ✗"} · Token set but invalid/expired. App ID 1425131170092580.</p>
              </div>
            </div>
          </div>
        </div>
      ) : fbConfig && !fbConfig.configured ? (
        <div className="flex gap-3 rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="min-w-0">
            <p className="font-semibold">Facebook publishing is not configured yet</p>
            <p className="mt-1 text-amber-800">Add <code className="rounded bg-white px-1 py-0.5 font-mono text-xs ring-1 ring-black/10">FACEBOOK_PAGE_ID</code> and <code className="rounded bg-white px-1 py-0.5 font-mono text-xs ring-1 ring-black/10">FACEBOOK_PAGE_TOKEN</code> in Vercel → Settings → Environment Variables (Production + Preview), then redeploy. Token must be a <em>Page</em> token (Graph API Explorer → User or Page = your Page, with <code>pages_manage_posts</code>). Current: Page {fbConfig.pageIdSet ? `“${fbConfig.pageIdPreview}” ✓` : "missing ✗"} · Token {fbConfig.tokenSet ? "set ✓" : "missing ✗"}.</p>
            <p className="mt-1 text-xs text-amber-700">Until this is set, Publish will show “Facebook Page token is not configured.” — generate captions and Copy still works.</p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* Controls */}
        <div className="space-y-4">
          <div className="adm-card p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Wand2 className="h-4 w-4 text-gold-deep" /> Generator
            </h2>
            <p className="mt-1 text-xs leading-5 text-black/60">Templates + your live menu. Text-only, ready to paste into <strong className="font-semibold text-charcoal">Facebook</strong> — auto-shares to Instagram when your Page is linked.</p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="adm-label">Post type</label>
                <div className="mt-1.5 grid gap-2">
                  {TEMPLATES.map((t) => (
                    <div key={t.id}>
                      <button
                        type="button"
                        onClick={() => setTemplate(t.id)}
                        className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${template === t.id ? "border-gold bg-gold/10" : "border-black/10 bg-white hover:border-black/15"}`}
                      >
                        <p className={`text-sm font-semibold ${template === t.id ? "text-gold-deep" : "text-charcoal"}`}>{t.label}</p>
                        <p className="text-xs leading-4 text-black/55">{t.desc}</p>
                      </button>
                      {t.id === "dish" && template === "dish" ? (
                        <div className="mt-2 rounded-xl border border-gold/20 bg-white p-3 shadow-sm">
                          <label className="adm-label">Dish to spotlight</label>
                          <select className="adm-input mt-1" value={dishId ?? ""} onChange={(e) => setDishId(Number(e.target.value))}>
                            {dishesByCategory.map(([cat, list]) => (
                              <optgroup key={cat} label={cat}>
                                {list.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name} — {formatPrice(d.pricePence)} {d.description ? `· ${d.description.slice(0, 40)}` : ""}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          {dish ? (
                            <p className="mt-1.5 text-xs leading-5 text-black/55">
                              {dish.categoryName} · {formatPrice(dish.pricePence)}
                              {dish.description ? ` — ${dish.description}` : ""}
                            </p>
                          ) : (
                            <p className="mt-1.5 text-xs text-amber-700">No dishes found. Add dishes in Menu & prices.</p>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>

              {template === "offer" ? (
                <div>
                  <label className="adm-label">Active offer</label>
                  {offers.length === 0 ? (
                    <p className="mt-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 ring-1 ring-amber-200">
                      No active offers. Create one in Marketing → Offers, or use Custom line below.
                    </p>
                  ) : (
                    <select className="adm-input mt-1" value={offerId ?? ""} onChange={(e) => setOfferId(Number(e.target.value))}>
                      {offers.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.title} — {o.status} · {o.ctaText}
                        </option>
                      ))}
                    </select>
                  )}
                  {offer ? <p className="mt-1.5 text-xs leading-5 text-black/55">{offer.description || "No description"}</p> : null}
                </div>
              ) : null}

              <div>
                <label className="adm-label">
                  Custom line <span className="font-normal text-black/45">(optional)</span>
                </label>
                <textarea
                  className="adm-input mt-1 min-h-20"
                  placeholder={
                    template === "dish"
                      ? "e.g. Vegan-friendly · add extra chilli if you like it hot"
                      : template === "review"
                        ? "e.g. Mention code THANKYOU for a little extra on next collection"
                        : "e.g. Free prawn crackers with orders over £40 this week"
                  }
                  maxLength={220}
                  value={customLine}
                  onChange={(e) => setCustomLine(e.target.value)}
                />
                <p className="mt-1 text-right text-[11px] text-black/40">{customLine.length}/220</p>
              </div>

              <div>
                <label className="adm-label">Call to action</label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(
                    [
                      ["order", "Order collection"],
                      ["book", "Book a table"],
                      ["both", "Order + Book"],
                      ["review", "Google review"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setCta(value)}
                      className={`rounded-full px-3 py-2 text-sm font-medium transition ${cta === value ? "bg-charcoal text-cream" : "bg-black/5 text-charcoal hover:bg-black/10"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={withEmoji} onChange={(e) => setWithEmoji(e.target.checked)} className="h-4 w-4 rounded border-black/20" />{" "}
                  <span>Emoji</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={withHashtags} onChange={(e) => setWithHashtags(e.target.checked)} className="h-4 w-4 rounded border-black/20" />{" "}
                  <span>Hashtags</span>
                </label>
              </div>

              <div className="adm-card overflow-hidden border-dashed bg-white">
                <div className="p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold"><Upload className="h-4 w-4 text-gold-deep" /> Post image <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-900">Auto-default fixes blank card</span></p>
                  {template === "dish" && dish?.imageSrc ? (
                    <p className="mt-1 text-xs leading-5 text-black/55"><strong className="font-semibold text-emerald-900">Auto-selected: {dish.name} photo</strong> — we’ll use the gallery image for this dish so you don’t need to upload. The preview below shows it — upload a different photo above to override. Publishes as a Facebook photo every time (auto-shares to Instagram when linked). 1080×1080 square ideal for IG, 4:3 for Facebook.</p>
                  ) : (
                    <p className="mt-1 text-xs leading-5 text-black/55">Upload a dish or dining-room photo — it appears in the previews. <strong className="font-semibold text-charcoal">If you don't upload, we automatically use our Thai spread photo</strong> so your Facebook post never shows that blank white box you saw. Publishes as a Facebook photo every time (auto-shares to Instagram when linked). 1080×1080 square ideal for IG, 4:3 for Facebook. Max 4 MB (we compress larger files for you).</p>
                  )}
                  <label
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={onDrop}
                    className={`mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed bg-cream px-4 py-6 text-center transition ${dragOver ? "border-gold bg-gold/10" : "border-black/10 hover:border-gold/40 hover:bg-gold/5"}`}
                  >
                    <Camera className="h-6 w-6 text-black/30" />
                    <span className="text-sm font-medium text-charcoal">Click to upload or drag & drop</span>
                    <span className="text-xs text-black/45">PNG, JPEG or WebP — or leave empty for Thai spread</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onPublishImage} className="hidden" />
                  </label>
                  {publishImage ? (
                    <div className="mt-3 flex items-center gap-3">
                      <img src={publishImage} alt="Publish preview" className="h-16 w-24 rounded-lg object-cover ring-1 ring-black/10" />
                      <button type="button" onClick={() => setPublishImage(null)} className="adm-btn">{usingAutoDishImage ? "Use dish photo instead" : "Use default instead"}</button>
                      <span className="text-xs text-black/50">{Math.round(publishImage.length / 1024)} KB · will post as Facebook photo</span>
                    </div>
                  ) : template === "dish" && dish?.imageSrc ? (
                    <div className="mt-3 flex items-center gap-3 rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
                      <img src={dish.imageSrc} alt={`${dish.name} photo`} className="h-16 w-24 rounded-lg object-cover ring-1 ring-black/10" />
                      <div className="text-xs leading-5">
                        <p className="font-semibold text-emerald-900">Using {dish.name} photo — automatic</p>
                        <p className="text-black/60">{dishImageLoading ? "Loading for publish…" : dishImageDataUrl ? `${Math.round(dishImageDataUrl.length / 1024)} KB ready — will post as Facebook photo` : "We’ll publish this dish photo. Upload above to use a different image."} Auto-shares to IG.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex items-center gap-3 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
                      <img src={DEFAULT_FB_IMAGE} alt="Default Thai spread" className="h-16 w-24 rounded-lg object-cover ring-1 ring-black/10" />
                      <div className="text-xs leading-5">
                        <p className="font-semibold text-amber-900">No upload? We'll use Thai spread photo</p>
                        <p className="text-black/60">Fixes the blank white link card — every post now always has a picture & auto-shares to IG. Upload above to override.</p>
                      </div>
                    </div>
                  )}
                  {/* Inline result also shown here for when user is scrolled to controls — global sticky banner is the primary. Duplicated intentionally. */}
                  {publishMsg ? (
                    <p className={`mt-3 rounded-xl px-3 py-2.5 text-xs leading-5 ${publishMsg.type === "ok" ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200" : "bg-red-50 text-red-800 ring-1 ring-red-200"}`}>{publishMsg.text}</p>
                  ) : null}
                </div>
              </div>

              <div className="rounded-xl bg-cream-dark p-3 text-xs leading-5 text-black/60 ring-1 ring-black/5">
                <p className="font-semibold text-charcoal">Facebook first</p>
                <p className="mt-1">
                  Facebook links are clickable (<span className="font-mono text-[11px]">{SITE.url}/order</span>) and <span className="font-medium">image posts auto-share to Instagram</span> when your Page is linked in Meta Business Suite. Instagram alone shows “link in bio” — paste to Facebook and it covers both.
                </p>
              </div>
            </div>
          </div>

          <div className="adm-card p-4">
            <p className="text-xs font-semibold tracking-wide text-black/50 uppercase">Quick links</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a href={SITE.url} target="_blank" rel="noopener noreferrer" className="adm-btn">
                <ExternalLink /> Website
              </a>
              <a href={SITE.googleReviewUrl} target="_blank" rel="noopener noreferrer" className="adm-btn">
                <ExternalLink /> Google reviews
              </a>
              <a href={SITE.deliverooUrl} target="_blank" rel="noopener noreferrer" className="adm-btn">
                <ExternalLink /> Deliveroo
              </a>
            </div>
            <p className="mt-2 text-xs leading-5 text-black/50">
              {SITE.hoursSummary} · {SITE.addressLine}
            </p>
          </div>
        </div>

        {/* Previews — Facebook first */}
        <div className="space-y-5">
          {/* Facebook — dominant */}
          <section className="adm-card overflow-hidden ring-2 ring-[#1877F2]/10">
            <div className="flex items-center justify-between gap-3 border-b border-black/5 bg-[#1877F2]/10 px-4 py-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <MessageCircle className="h-4 w-4 text-[#1877F2]" /> Facebook — 3 ready-to-copy captions · clickable link
              </h3>
              <span className="rounded-full bg-[#1877F2] px-2.5 py-1 text-xs font-bold text-white">Primary</span>
            </div>
            <div className="grid gap-4 p-4">
              {facebook.map((text, i) => (
                <div key={i} className="rounded-2xl border border-black/10 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-bold tracking-wide text-black/50 uppercase">Variant {String.fromCharCode(65 + i)} · {text.length} chars</p>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => publish(text, 100 + i)} disabled={publishing !== null} className="inline-flex items-center gap-1.5 rounded-full bg-[#1877F2] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50" title={publishImage ? "Publishes your uploaded photo" : usingAutoDishImage ? `Publishes ${dish?.name ?? "dish"} photo — automatic` : "Publishes with our Thai spread photo — never blank"}>
                        {publishing === 100 + i ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        {publishing === 100 + i ? "Publishing…" : publishImage ? "Publish + IG" : usingAutoDishImage ? "Publish with dish photo + IG" : "Publish with Thai spread + IG"}
                      </button>
                      <CopyButton text={text} />
                    </div>
                  </div>
                  <img src={effectivePreviewSrc} alt="Post preview" className="mt-3 aspect-[4/3] w-full rounded-xl object-cover ring-1 ring-black/10" />
                  {!publishImage && usingAutoDishImage ? <p className="mt-1.5 text-center text-[11px] font-medium text-emerald-700">Auto dish photo — {dish?.name} — upload to override</p> : !publishImage ? <p className="mt-1.5 text-center text-[11px] font-medium text-black/45">House default — upload your own in “Post image” to override</p> : null}
                  <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-cream p-3 text-sm leading-6 text-charcoal ring-1 ring-black/5">
                    {text}
                  </pre>
                  {publishMsg && publishing === null ? (
                    <p className={`mt-2 rounded-lg px-3 py-2 text-xs ${publishMsg.type === "ok" ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-red-50 text-red-700 ring-1 ring-red-200"}`}>{publishMsg.text}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          {/* Instagram — secondary, auto-shared from Facebook */}
          <section className="adm-card overflow-hidden opacity-[0.96]">
            <div className="flex items-center justify-between gap-3 border-b border-black/5 bg-gradient-to-r from-fuchsia-50/60 to-amber-50/60 px-4 py-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-black/70">
                <Camera className="h-4 w-4 text-pink-600" /> Instagram — auto-shared from Facebook
              </h3>
              <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/60 ring-1 ring-black/10">via Facebook · link in bio</span>
            </div>
            <div className="grid gap-4 p-4">
              {insta.map((text, i) => (
                <div key={i} className="rounded-2xl border border-black/10 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-bold tracking-wide text-black/50 uppercase">Variant {String.fromCharCode(65 + i)} · {text.length} chars</p>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => publish(text, i)} disabled={publishing !== null} className="inline-flex items-center gap-1.5 rounded-full bg-pink-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-pink-700 disabled:opacity-50" title={publishImage ? "Publishes your uploaded photo" : usingAutoDishImage ? `Publishes ${dish?.name ?? "dish"} photo — automatic` : "Publishes with Thai spread default — always a picture"}>
                        {publishing === i ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        {publishing === i ? "Publishing…" : publishImage ? "Publish + IG" : usingAutoDishImage ? "Publish with dish photo + IG" : "Publish + IG"}
                      </button>
                      <CopyButton text={text} />
                    </div>
                  </div>
                  <img src={effectivePreviewSrc} alt="Post preview" className="mt-3 aspect-square w-full rounded-xl object-cover ring-1 ring-black/10" />
                  {!publishImage && usingAutoDishImage ? <p className="mt-1.5 text-center text-[11px] font-medium text-emerald-700">Auto dish photo square crop</p> : !publishImage ? <p className="mt-1.5 text-center text-[11px] font-medium text-black/45">House default square crop</p> : null}
                  <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-cream p-3 text-sm leading-6 text-charcoal ring-1 ring-black/5">
                    {text}
                  </pre>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a
                      href={`https://www.instagram.com/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="adm-btn inline-flex"
                    >
                      <ExternalLink /> Open Instagram
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(text)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="adm-btn"
                    >
                      <Share2 /> Share via WhatsApp
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="flex items-center gap-2 text-xs text-black/45">
            <Sparkles className="h-3.5 w-3.5" /> Facebook is primary — every post now includes a picture (your upload, auto dish photo for Dish spotlight, or Thai spread fallback) so you never get that blank white card. Instagram gets the image automatically when “Auto-share to Instagram” is on in Business Suite.
          </div>
        </div>
      </div>
    </div>
  );
}
