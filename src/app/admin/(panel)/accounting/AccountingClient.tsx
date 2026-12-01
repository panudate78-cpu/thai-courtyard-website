"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, Info, Calendar as CalIcon, Calculator, Wallet } from "lucide-react";
import { EXPENSE_CATEGORIES, PROVIDERS, mtdQuarterRange, vatQuarterRange, type AccountingProvider } from "@/lib/accounting";
import { londonNow } from "@/lib/hours";

const PROVIDER_ORDER: AccountingProvider[] = ["quickbooks", "xero", "sage", "freeagent", "generic"];

function todayIso() {
  return londonNow().date;
}
function monthStartIso() {
  const t = todayIso();
  return `${t.slice(0, 7)}-01`;
}
function taxYearFor(dateIso: string): number {
  // UK tax year starts 6 Apr. e.g. 2026-04-06 => 2026, 2026-03-31 => 2025
  const [y, m, d] = dateIso.split("-").map(Number);
  if (m > 4 || (m === 4 && d >= 6)) return y;
  return y - 1;
}
function fmtProvider(provider: AccountingProvider) {
  const p = PROVIDERS[provider];
  return p;
}

export default function AccountingClient() {
  const [start, setStart] = useState<string>(monthStartIso());
  const [end, setEnd] = useState<string>(todayIso());

  const query = useMemo(() => {
    const s = start || monthStartIso();
    const e = end || todayIso();
    return new URLSearchParams({ start: s, end: e }).toString();
  }, [start, end]);

  const rangeLabel = useMemo(() => `${start || "?"} → ${end || "?"}`, [start, end]);
  const expensesHref = `/api/admin/accounting/export?provider=expenses&${query}`;
  const currentTaxYear = taxYearFor(todayIso());

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="eyebrow-dark">Business</p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-charcoal sm:text-4xl">Accounting Exports</h1>
          <p className="mt-2 text-sm leading-6 text-black/60">
            One-click CSVs for <strong>QuickBooks Online, Xero, Sage</strong> and <strong>FreeAgent</strong> + <strong>HMRC quarterly</strong> ready. Sales: each non-cancelled
            collection order → sales receipt/invoice (Net + 20% VAT split). <strong>Full Package = Sales + Petty Cash & Expenses</strong> — one import for sales, one for spend — MTD quarterly in one go. Cancelled excluded.
          </p>
        </div>
      </header>

      <section className="adm-card p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <CalIcon className="h-4 w-4 text-gold-deep" aria-hidden="true" />
          Date range — Collection date
        </h2>
        <p className="mt-1 text-xs leading-5 text-black/55">
          Exports filter by <code className="rounded bg-cream px-1 py-0.5">collection_date</code> (when the food is collected), not the day the order was
          placed. Matches Sales/Reports revenue. Pick a HMRC quarter below or choose custom.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className="adm-label" htmlFor="acct-start">
              Start
            </label>
            <input id="acct-start" type="date" className="adm-input" value={start} onChange={(e) => setStart(e.target.value)} max={end || undefined} />
          </div>
          <div>
            <label className="adm-label" htmlFor="acct-end">
              End
            </label>
            <input id="acct-end" type="date" className="adm-input" value={end} onChange={(e) => setEnd(e.target.value)} min={start || undefined} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setStart(monthStartIso()); setEnd(todayIso()); }} className="adm-btn">
              This month
            </button>
            <button
              type="button"
              onClick={() => {
                const t = todayIso();
                const d = new Date(`${t}T12:00:00Z`);
                d.setUTCDate(d.getUTCDate() - 30);
                setStart(d.toISOString().slice(0, 10));
                setEnd(t);
              }}
              className="adm-btn"
            >
              Last 30 days
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-cream p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-charcoal">
            <Calculator className="h-3.5 w-3.5 text-gold-deep" aria-hidden="true" />
            HMRC Quarterly — one click (Making Tax Digital)
          </p>
          <p className="mt-1 text-[11px] leading-4 text-black/55">
            MTD for Income Tax: Q1 6 Apr–5 Jul, Q2 6 Jul–5 Oct, Q3 6 Oct–5 Jan, Q4 6 Jan–5 Apr. VAT is calendar quarters.
          </p>
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <span className="mr-1 self-center text-[11px] font-semibold text-black/60">MTD ITSA {currentTaxYear}/{String(currentTaxYear+1).slice(-2)}:</span>
              {[1,2,3,4].map((q) => {
                const r = mtdQuarterRange(q, currentTaxYear);
                const active = start === r.start && end === r.end;
                return (
                  <button key={`mtd-${q}`} type="button" onClick={() => { setStart(r.start); setEnd(r.end); }} className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${active ? "bg-charcoal text-cream ring-charcoal" : "bg-white text-charcoal ring-black/10 hover:bg-charcoal/5"}`}>
                    Q{q} {r.start.slice(5)}→{r.end.slice(5)}
                  </button>
                );
              })}
              <button type="button" onClick={() => { const r = mtdQuarterRange(1, currentTaxYear+1); setStart(r.start); setEnd(r.end); }} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium ring-1 ring-black/10 hover:bg-charcoal/5">Next year Q1 →</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="mr-1 self-center text-[11px] font-semibold text-black/60">VAT (calendar {todayIso().slice(0,4)}):</span>
              {[1,2,3,4].map((q) => {
                const r = vatQuarterRange(q, Number(todayIso().slice(0,4)));
                const active = start === r.start && end === r.end;
                return (
                  <button key={`vat-${q}`} type="button" onClick={() => { setStart(r.start); setEnd(r.end); }} className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${active ? "bg-teal-700 text-white ring-teal-700" : "bg-white text-charcoal ring-black/10 hover:bg-charcoal/5"}`}>
                    Q{q} {r.start.slice(5)}→{r.end.slice(5)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="mt-2 text-xs text-black/45">Range: {rangeLabel} • Times use London (Europe/London). Full Package = ring-fenced for HMRC quarter.</p>
      </section>

      {/* Full Package banner */}
      <section className="adm-card border-2 border-gold/30 bg-gold/5 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Wallet className="h-4 w-4 text-gold-deep" aria-hidden="true" />
          Full Package — Sales + Petty Cash & Expenses (HMRC quarterly)
        </h2>
        <p className="mt-1 text-xs leading-5 text-black/65">
          <strong>Sales CSV</strong> (below, per provider) + <strong>Petty Cash template</strong> = everything HMRC wants that quarter. Fill petty cash, import both files. No accountant data-entry.
          Categories: {EXPENSE_CATEGORIES.join(" · ")}.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={expensesHref} className="adm-btn-primary gap-2">
            <Download className="h-4 w-4" aria-hidden="true" />
            Download Petty Cash & Expenses template
          </a>
          <span className="self-center text-xs text-black/50">→ Add rows: Date, Supplier, Gross — we split Net/VAT on import. 4 example rows + 20 blank.</span>
        </div>
        <p className="mt-2 text-[11px] leading-4 text-black/45">
          File: <code className="rounded bg-white px-1 py-0.5">petty-cash-expenses-{start}-to-{end}.csv</code> • One file per quarter — keep with your sales CSV for that quarter.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {PROVIDER_ORDER.map((provider) => {
          const meta = fmtProvider(provider);
          const href = `/api/admin/accounting/export?provider=${provider}&${query}`;
          const iconTint =
            provider === "quickbooks"
              ? "bg-[#2ca01c]/10 text-[#2ca01c] ring-[#2ca01c]/20"
              : provider === "xero"
                ? "bg-[#13b5ea]/10 text-[#13b5ea] ring-[#13b5ea]/20"
                : provider === "sage"
                  ? "bg-[#00dc00]/10 text-[#008000] ring-[#00dc00]/20"
                  : provider === "freeagent"
                    ? "bg-[#3a7bd5]/10 text-[#3a7bd5] ring-[#3a7bd5]/20"
                    : "bg-charcoal/5 text-charcoal ring-black/10";
          return (
            <div key={provider} className="adm-card flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ring-1 ${iconTint}`}>
                    <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-2 font-semibold">{meta.label}</h3>
                  <p className="mt-1 line-clamp-3 text-xs leading-5 text-black/60">{meta.hint}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={href} className="adm-btn-primary gap-2">
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download CSV
                </a>
                <a href={href} target="_blank" rel="noopener noreferrer" className="adm-btn">
                  Preview
                </a>
              </div>
              <p className="mt-3 text-[11px] leading-4 text-black/45">
                File: <code className="rounded bg-cream px-1 py-0.5">{meta.file.replace(".csv", `-${start}-to-${end}.csv`)}</code>
              </p>
            </div>
          );
        })}
        {/* Expenses template card inline with sales */}
        <div className="adm-card flex flex-col border-2 border-gold/20 bg-cream p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gold/10 text-gold-deep ring-1 ring-gold/20">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-2 font-semibold">Petty Cash & Expenses</h3>
              <p className="mt-1 text-xs leading-5 text-black/60">Fill after service: Date, Supplier, Description, Gross. Keep receipts. Maps to QuickBooks Expenses / Xero Bills / Sage PI.</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={expensesHref} className="adm-btn-primary gap-2">
              <Download className="h-4 w-4" aria-hidden="true" />
              Download template
            </a>
            <a href={expensesHref} target="_blank" rel="noopener noreferrer" className="adm-btn">
              Preview
            </a>
          </div>
          <p className="mt-2 text-xs leading-4 text-black/60">Categories: {EXPENSE_CATEGORIES.slice(0,4).join(", ")}…</p>
          <p className="mt-1 text-[11px] leading-4 text-black/45">
            File: <code className="rounded bg-white px-1 py-0.5">petty-cash-expenses-{start}-to-{end}.csv</code>
          </p>
        </div>
      </section>

      <section className="adm-card p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Info className="h-4 w-4 text-gold-deep" aria-hidden="true" />
          How to use (VAT & import) — quarterly
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-6 text-black/65">
          <li>
            CSV amounts are <strong>gross VAT-inclusive</strong> as stored. Exports split <strong>Net = Gross ÷ 1.2</strong> +{" "}
            <strong>VAT 20%</strong>. If you are <em>not</em> VAT-registered, in your accounting import mapping change tax code to{" "}
            <code className="rounded bg-cream px-1 py-0.5">No VAT</code> / <code className="rounded bg-cream px-1 py-0.5">T9</code> /{" "}
            <code className="rounded bg-cream px-1 py-0.5">0%</code> and it will post Net = Gross.
          </li>
          <li>
            Each row = one <strong>non-cancelled</strong> collection order. Description ={" "}
            <code className="rounded bg-cream px-1 py-0.5">Collection Order #THAI-123 — 3 items — 2025-11-20 18:30</code>. Delivery/Deliveroo
            fees are not in this site — add separately if needed.
          </li>
          <li>
            <strong>Full Package quarterly:</strong> Download <em>Sales CSV</em> (e.g. Xero) + <em>Petty Cash template</em> for same quarter, fill spend, import both. One HMRC quarter = two files. Keep <code className="rounded bg-cream px-1 py-0.5">petty-cash-expenses-2026-04-06-to-2026-07-05.csv</code> with <code className="rounded bg-cream px-1 py-0.5">xero-sales-invoices-2026-04-06-to-2026-07-05.csv</code>.
          </li>
          <li>
            <strong>QuickBooks:</strong> Sales → Gear → Import data → Sales Receipts. Expenses → + New → Expense → fill or Import Bank Data. Item = <code className="rounded bg-cream px-1 py-0.5">Collection Sales : Food</code> — create once in
            Products & Services → Sales → Income: Sales.
          </li>
          <li>
            <strong>Xero:</strong> Sales → Business → Invoices → Import. Expenses → Business → Bills to Pay → Import. AccountCode <code className="rounded bg-cream px-1 py-0.5">200</code> (Sales), TaxType{" "}
            <code className="rounded bg-cream px-1 py-0.5">20% (VAT on Income)</code>. Currency GBP.
          </li>
          <li>
            <strong>Sage:</strong> Sales Type <code className="rounded bg-cream px-1 py-0.5">SI</code>, Nominal <code className="rounded bg-cream px-1 py-0.5">4000</code>, Tax T1 (20%) — T9 for No VAT. Expenses Type <code className="rounded bg-cream px-1 py-0.5">PI</code>, Nominal 5000-range.
          </li>
          <li>
            <strong>FreeAgent:</strong> Price = Net, VAT 20% added by FreeAgent to reach Gross. Category Sales, payment On Collection.
          </li>
        </ul>
        <p className="mt-3 rounded-xl bg-cream px-3 py-2 text-xs leading-5 text-black/55">
          <strong>HMRC is 4× a year now.</strong> Use MTD ITSA buttons for Income Tax (6 Apr quarters) and VAT buttons for VAT. Download both CSVs per quarter — no more year-end shoebox. For full API sync (auto-post on order paid) ask to upgrade to OAuth for QuickBooks/Xero.
        </p>
      </section>
    </div>
  );
}
