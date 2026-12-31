"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Inbox,
  Mail,
  Pause,
  Phone,
  Printer,
  RefreshCw,
  Search,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { escapeHtml, formatPrice } from "@/lib/format";
import { formatDateLong, fromMinutes, londonDateTime, londonNow, relativeDayLabel, toMinutes, type LondonNow } from "@/lib/hours";
import { POLL_INTERVALS, SERVICE_WINDOW, isServiceWindowOpen } from "@/lib/refresh-schedule";
import { usePolling, useServiceWindow } from "@/lib/use-polling";
import type { OrderStatus, OrderView } from "@/lib/types";

const STATUS_STYLE: Record<OrderStatus, { label: string; className: string }> = {
  new: { label: "New", className: "bg-amber-100 text-amber-900 ring-amber-300" },
  accepted: { label: "Preparing", className: "bg-sky-100 text-sky-900 ring-sky-300" },
  ready: { label: "Ready", className: "bg-emerald-100 text-emerald-900 ring-emerald-300" },
  collected: { label: "Collected", className: "bg-black/5 text-black/60 ring-black/10" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-800 ring-red-300" },
};

const EMAIL_STATUS: Record<string, string> = {
  sent: "Email sent",
  logged: "Email not configured",
  failed: "Email failed",
  pending: "Email sending…",
};

const ACTIVE: OrderStatus[] = ["new", "accepted", "ready"];

type Tab = "active" | "all" | OrderStatus;
const TABS: { id: Tab; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "new", label: "New" },
  { id: "accepted", label: "Preparing" },
  { id: "ready", label: "Ready" },
  { id: "collected", label: "Collected" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all", label: "All" },
];

function playChime(ctx: AudioContext) {
  const now = ctx.currentTime;

  [880, 1108.73, 1318.51, 880, 1108.73, 1318.51].forEach(
    (frequency, i) => {
      const offset = i * 0.7;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = frequency;

 gain.gain.setValueAtTime(0.0001, now + offset);
 
gain.gain.exponentialRampToValueAtTime(
1,
now + offset + 0.03
);
 
gain.gain.exponentialRampToValueAtTime(
0.0001,
now + offset + 1.0
);
 
osc.connect(gain);
gain.connect(ctx.destination);
 
osc.start(now + offset);
osc.stop(now + offset + 1.1);
    }
  );
}


function buildTicketHtml(order: OrderView): string {
  const e = escapeHtml;
  const placed = londonDateTime(order.createdAt);
  const rows = order.items
    .map(
      (i) =>
        `<tr><td style="padding:4px 0;vertical-align:top"><b>${i.quantity} x ${e(i.name)}</b>${
          i.options.length ? `<br><span style="font-size:12px">${e(i.options.map((o) => o.choice).join(", "))}</span>` : ""
        }</td><td style="padding:4px 0;text-align:right;vertical-align:top">${formatPrice(i.lineTotalPence)}</td></tr>`,
    )
    .join("");
  return (
    `<!doctype html><html><head><title>Order #${order.number}</title><style>body{font-family:ui-monospace,Menlo,Consolas,monospace;padding:16px;color:#000}h1{font-size:20px;margin:0 0 4px}table{width:100%;border-collapse:collapse;font-size:14px}hr{border:0;border-top:1px dashed #000;margin:10px 0}</style></head><body>` +
    `<h1>THAI COURTYARD</h1><div>COLLECTION ORDER <b>#${order.number}</b></div><hr>` +
    `<div><b>Collect:</b> ${e(formatDateLong(order.collectionDate))} at ${e(order.collectionTime)}</div>` +
    `<div><b>Name:</b> ${e(order.customerName)}</div><div><b>Tel:</b> ${e(order.phone)}</div><hr>` +
    `<table>${rows}</table><hr><table><tr><td><b>TOTAL - PAY ON COLLECTION</b></td><td style="text-align:right"><b>${formatPrice(
      order.subtotalPence,
    )}</b></td></tr></table>` +
    (order.instructions ? `<hr><div><b>NOTES:</b> ${e(order.instructions)}</div>` : "") +
    `<hr><div style="font-size:12px">Placed ${e(placed.time)} on ${e(formatDateLong(placed.date))}</div>` +
    `<script>window.onload=function(){window.print();}</script></body></html>`
  );
}

function buildTicketText(order: OrderView): string {
  const placed = londonDateTime(order.createdAt);
  const line = "------------------------------";
  const lines: string[] = [];
  lines.push("      THAI COURTYARD");
  lines.push(`   COLLECTION ORDER #${order.number}`);
  lines.push(line);
  lines.push(`Collect: ${formatDateLong(order.collectionDate)} at ${order.collectionTime}`);
  lines.push(`Name: ${order.customerName}`);
  lines.push(`Tel: ${order.phone}`);
  if (order.email) lines.push(`Email: ${order.email}`);
  lines.push(line);
  for (const i of order.items) {
    lines.push(`${i.quantity} x ${i.name}`);
    if (i.options.length) lines.push(`  ${i.options.map((o) => o.choice).join(" / ")}`);
  }
  lines.push(line);
  lines.push(`TOTAL - PAY ON COLLECTION  ${formatPrice(order.subtotalPence)}`);
  lines.push(line);
  if (order.instructions) lines.push(`NOTES: ${order.instructions}`);
  if (order.instructions) lines.push(line);
  lines.push(`Placed ${placed.time} on ${formatDateLong(placed.date)}`);
  lines.push("");
  lines.push("");
  lines.push("");
  return lines.join("\n");
}

function tryRawBTPrint(orderOrHtml: OrderView | string): boolean {
  // RawBT shares the same thermal that SumUp uses — no fight, it queues.
  // Correct format per https://rawbt.ru/start.html : intent:TEXT#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end
  // TEXT must be encodeURIComponent, not HTML — thermal prints plain text (ESC/POS), HTML would print tags.
  // We use plain text ticket (below) for RawBT; HTML is only for browser fallback.
  if (typeof navigator === "undefined" || typeof window === "undefined") return false;
  const isAndroid = /Android/i.test(navigator.userAgent);
  if (!isAndroid) return false;
  try {
    const text = typeof orderOrHtml === "string" ? orderOrHtml : buildTicketText(orderOrHtml);
    // Use plain text — shorter, reliable, no HTML tags on receipt
    const encoded = encodeURIComponent(text);
    // Simple, correct RawBT intent — no action/type/fallback (those break handling)
    const intentUrl = `intent:${encoded}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end`;
    // rawbt.ru docs use window.location.href — iframe is often blocked for intents
    // Using location.href navigates to RawBT; Chrome will return after print.
    // We log for debugging (admin can see in console if RawBT not installed)
    console.info("[print] RawBT intent", intentUrl.slice(0, 120) + "...");
    window.location.href = intentUrl;
    return true;
  } catch (e) {
    console.warn("[print] RawBT failed", e);
    return false;
  }
}

function printViaIframe(html: string): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);
  const w = iframe.contentWindow;
  if (!w) {
    document.body.removeChild(iframe);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  // w.print is called onload inside html, but ensure fallback
  setTimeout(() => {
    try { w.focus(); w.print(); } catch {}
    setTimeout(() => {
      try { document.body.removeChild(iframe); } catch {}
    }, 1000);
  }, 400);
}

function printTicket(order: OrderView): void {
  // On Android with RawBT installed (shared with SumUp) — queue plain text to thermal.
  // Do NOT also open window.print — that is what caused "same print screen" both at home and restaurant.
  if (tryRawBTPrint(order)) {
    return;
  }
  // Desktop / iPhone / no RawBT — fall back to browser print preview (HTML ticket)
  const html = buildTicketHtml(order);
  // PWA-safe: try window.open, else hidden iframe
  const w = window.open("", "_blank", "width=420,height=720");
  if (w) {
    w.document.write(html);
    w.document.close();
  } else {
    printViaIframe(html);
  }
}

// For testing from non-Android ("from here"), force browser print even on Android
function printTicketViaBrowser(order: OrderView): void {
  const html = buildTicketHtml(order);
  const w = window.open("", "_blank", "width=420,height=720");
  if (w) {
    w.document.write(html);
    w.document.close();
  } else {
    printViaIframe(html);
  }
}

type Props = { initialOrders: OrderView[]; scope: "live" | "all"; today: string };

export function OrdersBoard({ initialOrders, scope, today }: Props) {
  const router = useRouter();
  const [orders, setOrders] = useState(initialOrders);
  const [tab, setTab] = useState<Tab>(scope === "live" ? "active" : "all");
  const [query, setQuery] = useState("");
 const [soundOn, setSoundOn] = useState(() => {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("soundOn") === "true";
});
  const [autoPrintOn, setAutoPrintOn] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("tc_autoPrint") === "true";
  });

  const [busyId, setBusyId] = useState<number | null>(null);
  const [fresh, setFresh] = useState<number[]>([]);
  const [now, setNow] = useState<LondonNow | null>(null);
  const [lastUpdated, setLastUpdated] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [testBusy, setTestBusy] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const known = useRef(new Set(initialOrders.map((o) => o.id)));
  const audio = useRef<AudioContext | null>(null);
  const soundRef = useRef(false);
  const autoPrintRef = useRef(false);
  const alarmTimer = useRef<ReturnType<typeof setInterval> | null>(null);
function startAlarm() {
  if (!audio.current) return;
  if (alarmTimer.current) return;

  playChime(audio.current);

  alarmTimer.current = setInterval(() => {
    if (audio.current) {
      playChime(audio.current);
    }
  }, 5000);
}

function stopAlarm() {
  if (alarmTimer.current) {
    clearInterval(alarmTimer.current);
    alarmTimer.current = null;
  }
}

  // `fresh` skips the server-side snapshot used outside trading hours, so the
  // Refresh button always returns live orders even when auto-refresh is paused.
  const refresh = useCallback(async (fresh = false) => {
    try {
      const res = await fetch(`/api/admin/orders?scope=${scope}${fresh ? "&fresh=1" : ""}`, { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
if (!res.ok) throw new Error("Could not refresh orders — retrying…");

const data = (await res.json()) as { orders: OrderView[] };

const incoming = data.orders.filter((o) => !known.current.has(o.id));

data.orders.forEach((o) => known.current.add(o.id));

if (incoming.length) {
  setFresh((f) => [...f, ...incoming.map((o) => o.id)]);

  if (soundRef.current && audio.current) {
  playChime(audio.current);
}
  // Auto-print via RawBT queue (shares printer with SumUp) — no tap needed
  // Paused outside Tue–Sat 12:00–21:00 like the website — saves CU + no night kitchen prints
  if (autoPrintRef.current) {
    const windowOpen = isServiceWindowOpen();
    for (const o of incoming) {
      const isTest = o.customerName.includes("TEST") || o.phone === "07000 000000" || (o.instructions && o.instructions.includes("TEST TICKET"));
      if (!windowOpen && !isTest) continue;
      try {
        printTicket(o);
      } catch {}
    }
  }

  router.refresh();
}
      
      setOrders(data.orders);
      const current = londonNow();
      setNow(current);
      setLastUpdated(fromMinutes(current.minutes));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed");
    }
  }, [scope, router]);

  // Auto-refresh only runs while the restaurant is trading and this tab is
  // visible: every poll is a database query, and a timer that fires all day
  // keeps the database awake (and billing compute) around the clock.
  useEffect(() => {
    const current = londonNow();
    setNow(current);
    setLastUpdated(fromMinutes(current.minutes));
  }, []);

  const serviceWindow = useServiceWindow();
  // The push stream is only held while the service window is open, so an idle
  // tab never holds a connection overnight. When the stream is up we rely on
  // pushes alone (no interval polling); if the stream drops we fall back to
  // the 20s poll as the safety net.
  const autoRefreshEnabled = serviceWindow.open === true;
  const [streamUp, setStreamUp] = useState(false);

  useEffect(() => {
    if (!autoRefreshEnabled || typeof window === "undefined") return;

    let es: EventSource | null = null;

    const openStream = () => {
      es?.close();
      const next = new EventSource("/api/admin/orders/stream");
      es = next;
      next.onopen = () => setStreamUp(true);
      next.onmessage = () => void refresh();
      next.onerror = () => setStreamUp(false);
    };

    // Only hold the connection while the tab is visible — a hidden tab must
    // not pin a dedicated connection + lambda overnight.
    if (document.visibilityState !== "hidden") openStream();

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        es?.close();
        es = null;
        setStreamUp(false);
      } else {
        openStream();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      es?.close();
      es = null;
    };
  }, [autoRefreshEnabled, refresh]);

  usePolling(refresh, { intervalMs: POLL_INTERVALS.ordersMs, enabled: autoRefreshEnabled && !streamUp });

  useEffect(() => {
    const pending = orders.filter((o) => o.status === "new").length;
    document.title = pending ? `(${pending}) New order${pending > 1 ? "s" : ""} · Thai Courtyard Admin` : "Orders · Thai Courtyard Admin";
  }, [orders]);

  function toggleSound() {
    if (!audio.current) {
      const Ctor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) audio.current = new Ctor();
    }
    const next = !soundRef.current;
    soundRef.current = next;
    setSoundOn(next);
localStorage.setItem("soundOn", String(next));
    if (next && audio.current) {
      void audio.current.resume();
      playChime(audio.current);
    }
  }

  function toggleAutoPrint() {
    const next = !autoPrintRef.current;
    autoPrintRef.current = next;
    setAutoPrintOn(next);
    localStorage.setItem("tc_autoPrint", String(next));
    if (next) {
      // Test that RawBT / print is reachable without wasting paper — just log
      console.info("[orders] Auto-print enabled — next new order will print via RawBT queue (shared with SumUp)");
    }
  }

  async function sendTestTicket() {
    setTestBusy(true);
    setTestMsg(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/orders/test", { method: "POST", cache: "no-store" });
      if (res.status === 401) { window.location.href = "/admin/login"; return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send test ticket");
      setTestMsg(`🧪 Test ticket #${data.number} sent — tablet will print in ~10s if AUTO-PRINT ON (collect ${data.date} ${data.testTime})`);
      // Refresh immediately so remote device also sees it
      await refresh(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTestBusy(false);
    }
  }

  // Keep refs in sync with state (for polling callback which closes over refs)
  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);
  useEffect(() => {
    autoPrintRef.current = autoPrintOn;
  }, [autoPrintOn]);
  // Init refs from storage on mount
  useEffect(() => {
    autoPrintRef.current = localStorage.getItem("tc_autoPrint") === "true";
    soundRef.current = localStorage.getItem("soundOn") === "true";
  }, []);

  // Keep tablet screen awake when AUTO-PRINT ON — otherwise Chrome suspends polling when screen off
  // Uses Wake Lock API (Chrome Android) — falls back gracefully on iOS/desktop
  // Also paused outside Tue–Sat 12:00–21:00 like the website
  useEffect(() => {
    if (!autoPrintOn || !isServiceWindowOpen()) return;
    let lock: WakeLockSentinel | null = null;
    let released = false;
    async function requestLock() {
      try {
        // @ts-ignore — Wake Lock is not in TS DOM yet on all browsers
        if ("wakeLock" in navigator && (navigator as any).wakeLock?.request) {
          // @ts-ignore
          lock = await (navigator as any).wakeLock.request("screen");
          lock?.addEventListener("release", () => {
            if (!released && document.visibilityState === "visible" && autoPrintRef.current && isServiceWindowOpen()) {
              // Re-request if released by system (e.g. low battery)
              setTimeout(() => { if (autoPrintRef.current) requestLock(); }, 1000);
            }
          });
        }
      } catch {}
    }
    requestLock();
    const onVisibility = () => {
      if (document.visibilityState === "visible" && autoPrintRef.current && isServiceWindowOpen()) requestLock();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", onVisibility);
      try { lock?.release(); } catch {}
    };
  }, [autoPrintOn]);

  async function setStatus(order: OrderView, status: OrderStatus) {
    if (status === "cancelled" && !window.confirm(`Cancel order #${order.number} for ${order.customerName}?`)) return;
    setBusyId(order.id);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { order?: OrderView; error?: string };
      const updated = data.order;
      if (!res.ok || !updated) throw new Error(data.error || "Could not update the order");
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setFresh((f) => f.filter((id) => id !== order.id));
      stopAlarm();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the order");
    } finally {
      setBusyId(null);
    }
  }

  const counts = useMemo(() => {
    const result: Record<Tab, number> = { active: 0, all: orders.length, new: 0, accepted: 0, ready: 0, collected: 0, cancelled: 0 };
    for (const o of orders) {
      result[o.status] += 1;
      if (ACTIVE.includes(o.status)) result.active += 1;
    }
    return result;
  }, [orders]);

  const todayDate = now?.date ?? today;
  const q = query.trim().toLowerCase();
  const filtered = orders.filter((o) => {
    if (tab === "active" && !ACTIVE.includes(o.status)) return false;
    if (tab !== "active" && tab !== "all" && o.status !== tab) return false;
    if (q && !`${o.number} ${o.customerName} ${o.phone} ${o.email ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm ring-1 ring-black/5" role="group" aria-label="Filter orders">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition ${
                tab === t.id ? "bg-charcoal text-cream" : "text-black/70 hover:bg-black/5"
              }`}
            >
              {t.label}
              {counts[t.id] > 0 ? <span className="ml-1.5 text-xs opacity-70">{counts[t.id]}</span> : null}
            </button>
          ))}
        </div>
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-black/40" aria-hidden="true" />
          <label htmlFor={`order-search-${scope}`} className="sr-only">
            Search orders
          </label>
          <input
            id={`order-search-${scope}`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone or order no."
            className="adm-input pl-9"
          />
        </div>
        <button type="button" onClick={toggleSound} className={soundOn ? "adm-btn-primary" : "adm-btn"} aria-pressed={soundOn}>
          {soundOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
          {soundOn ? "ORDER ALERTS ACTIVE" : "ENABLE ORDER ALERTS"}
        </button>
        <button
          type="button"
          onClick={toggleAutoPrint}
          className={autoPrintOn ? "adm-btn-primary" : "adm-btn"}
          aria-pressed={autoPrintOn}
          title={autoPrintOn ? "Auto-print ON — Tue–Sat 12:00–21:00 via RawBT (shared with SumUp). Paused outside hours like the website." : "Tap to auto-print new orders Tue–Sat 12:00–21:00 via RawBT (paused outside hours like website)"}
        >
          <Printer aria-hidden="true" />
          {autoPrintOn ? "AUTO-PRINT ON" : "AUTO-PRINT OFF"}
        </button>
        <button
          type="button"
          onClick={() => void sendTestTicket()}
          disabled={testBusy}
          className="adm-btn bg-amber-50 text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100 disabled:opacity-50"
          title="Create a TEST order on the server — every connected tablet with AUTO-PRINT ON will print it (works from home)"
        >
          <Printer aria-hidden="true" />
          {testBusy ? "Sending…" : "Send Test to Kitchen"}
        </button>
        <button type="button" onClick={() => void refresh(true)} className="adm-btn" aria-label="Refresh orders">
          <RefreshCw aria-hidden="true" />
          <span className="hidden sm:inline">{lastUpdated ? `Updated ${lastUpdated}` : "Refresh"}</span>
        </button>
        {serviceWindow.open === true ? (
          <span
            title={`Server pushes a new-order event the moment an order arrives — no interval polling while the stream is up (falls back to every ${POLL_INTERVALS.ordersMs / 1000}s if the stream drops).`}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            Auto-refresh · live
          </span>
        ) : serviceWindow.open === false ? (
          <span
            title={`Auto-refresh is switched off outside ${SERVICE_WINDOW.label} to save database compute. Press Refresh to check now.`}
            className="inline-flex items-center gap-1.5 rounded-full bg-black/5 px-2.5 py-1 text-[11px] font-semibold text-black/60 ring-1 ring-black/10"
          >
            <Pause className="h-3 w-3" aria-hidden="true" />
            Auto-refresh paused · back {serviceWindow.resumes}
          </span>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {testMsg ? (
        <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
          {testMsg}
        </p>
      ) : null}
      {fresh.length > 0 ? (
  <div
    role="status"
    className="animate-pulse rounded-xl border-4 border-red-600 bg-red-600 p-4 text-center text-xl font-bold text-white shadow-lg"
  >
    🚨 NEW ORDER RECEIVED 🚨
    <div className="mt-1 text-sm font-medium">
      {fresh.length} new order{fresh.length > 1 ? "s" : ""}
    </div>
  </div>
) : null}

      {filtered.length === 0 ? (
        <div className="adm-card flex flex-col items-center p-10 text-center text-black/50">
          <Inbox className="h-10 w-10" aria-hidden="true" />
          <p className="mt-3 font-medium">No orders here yet.</p>
          <p className="text-sm">New collection orders will appear automatically.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {filtered.map((o) => {
            const style = STATUS_STYLE[o.status];
            const placed = londonDateTime(o.createdAt);
            const isToday = o.collectionDate === todayDate;
            const diff = now && isToday ? toMinutes(o.collectionTime) - now.minutes : null;
            const isActive = ACTIVE.includes(o.status);
            const dueSoon = isActive && diff !== null && diff <= 30;
            const dueText = diff === null ? "" : diff > 0 ? `in ${diff} min` : diff === 0 ? "due now" : `${-diff} min overdue`;
            const busy = busyId === o.id;
            return (
              <article
                key={o.id}
                className={`adm-card flex flex-col p-5 ${fresh.includes(o.id) ? "ring-4 ring-red-500 animate-pulse" : ""} ${isActive ? "" : "opacity-80"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-black/45 uppercase">Collection order</p>
                    <h3 className="text-2xl font-bold">#{o.number}</h3>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${style.className}`}>{style.label}</span>
                </div>
                <p
                  className={`mt-3 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
                    dueSoon ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-black/[0.03]"
                  }`}
                >
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  Collect {relativeDayLabel(o.collectionDate, todayDate)} at {o.collectionTime}
                  {isActive && dueText ? <span className="font-normal text-black/55">· {dueText}</span> : null}
                </p>
                <div className="mt-3 text-sm">
                  <p className="font-semibold">
                  {o.customerName}
                  </p>
                  {o.customerStatus ? (
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                  {o.customerStatus}
                  </p>
                  ) : null}
                  <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-black/65">
                  
                    <a href={`tel:${o.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 hover:underline">
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {o.phone}
                    </a>
                    {o.email ? (
                      <a href={`mailto:${o.email}`} className="inline-flex items-center gap-1 break-all hover:underline">
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        {o.email}
                      </a>
                    ) : null}
                  </p>
                </div>
                <ul className="mt-3 divide-y divide-black/5 border-y border-black/5 text-sm">
                  {o.items.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3 py-2">
                      <span>
                        <b>{i.quantity} ×</b> {i.name}
                        {i.options.length ? (
                          <span className="block text-xs text-black/55">{i.options.map((op) => op.choice).join(" · ")}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0">{formatPrice(i.lineTotalPence)}</span>
                    </li>
                  ))}
                </ul>
                {o.instructions ? (
                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
                    <b>Instructions:</b> {o.instructions}
                  </p>
                ) : null}
                <div className="mt-3 flex items-end justify-between gap-3 text-xs text-black/50">
                  <span>
                    Placed {placed.time}
                    {placed.date !== todayDate ? ` · ${relativeDayLabel(placed.date, todayDate)}` : ""}
                    <br />
                    {EMAIL_STATUS[o.emailStatus] ?? o.emailStatus}
                  </span>
                  <span className="text-right">
                    <span className="block text-lg font-bold text-charcoal">{formatPrice(o.subtotalPence)}</span>
                    Pay on collection
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {o.status === "new" ? (
                    <button type="button" className="adm-btn-primary flex-1" disabled={busy} onClick={() => setStatus(o, "accepted")}>
                      <ChefHat aria-hidden="true" /> Accept order
                    </button>
                  ) : null}
                  {o.status === "accepted" ? (
                    <button type="button" className="adm-btn-primary flex-1" disabled={busy} onClick={() => setStatus(o, "ready")}>
                      <CheckCircle2 aria-hidden="true" /> Mark ready
                    </button>
                  ) : null}
                  {o.status === "ready" ? (
                    <button type="button" className="adm-btn-primary flex-1" disabled={busy} onClick={() => setStatus(o, "collected")}>
                      <Check aria-hidden="true" /> Collected &amp; paid
                    </button>
                  ) : null}
                  {!isActive ? (
                    <button type="button" className="adm-btn flex-1" disabled={busy} onClick={() => setStatus(o, "accepted")}>
                      <RefreshCw aria-hidden="true" /> Reopen
                    </button>
                  ) : null}
                  <button type="button" className="adm-btn" onClick={() => printTicket(o)} aria-label={`Print order ${o.number} via RawBT`} title="Print via RawBT (thermal, shares SumUp printer)">
                    <Printer aria-hidden="true" />
                  </button>
                  <button type="button" className="adm-btn" onClick={() => printTicketViaBrowser(o)} aria-label={`Browser print order ${o.number}`} title="Browser print preview (for testing from home)">
                    <span className="text-xs">🖨️</span>
                  </button>
                  {isActive ? (
                    <button
                      type="button"
                      className="adm-btn-danger"
                      disabled={busy}
                      onClick={() => setStatus(o, "cancelled")}
                      aria-label={`Cancel order ${o.number}`}
                    >
                      <X aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
