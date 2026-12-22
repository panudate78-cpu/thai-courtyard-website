import { CalendarDays } from "lucide-react";
import { getChristmasHolidays } from "@/lib/business/christmas-holidays";
import type { HolidayHour } from "@/lib/business/settings-model";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

function parseDate(date: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** Christmas & New Year window: Dec 15 → Jan 10, any year. */
function isChristmasSeason(date: string): boolean {
  const parsed = parseDate(date);
  if (!parsed) return false;
  if (parsed.month === 12 && parsed.day >= 15) return true;
  if (parsed.month === 1 && parsed.day <= 10) return true;
  return false;
}

type Row = { label: string; closed: boolean; open: string | null; close: string | null; note: string };

/** Collapse consecutive identical rows into "24 Dec" or "28–30 December" ranges, poster-style. */
function groupChristmasRows(holidays: HolidayHour[]): Row[] {
  const holidaysInOrder = [...holidays]
    .filter((row) => isChristmasSeason(row.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const rows: Row[] = [];
  let i = 0;
  while (i < holidaysInOrder.length) {
    const start = parseDate(holidaysInOrder[i].date);
    if (!start) { i += 1; continue; }
    const ident = holidaysInOrder[i];
    let end = start;
    let j = i + 1;
    while (j < holidaysInOrder.length) {
      const current = parseDate(holidaysInOrder[j].date);
      const prev = parseDate(holidaysInOrder[j - 1].date);
      if (!current || !prev) break;
      const consecutive =
        (current.month === prev.month && current.day === prev.day + 1 && current.year === prev.year) ||
        (current.month === 1 && current.day === 1 && prev.month === 12 && prev.day === 31 && current.year === prev.year + 1);
      if (!consecutive) break;
      const sameShape =
        holidaysInOrder[j].closed === ident.closed &&
        holidaysInOrder[j].open === ident.open &&
        holidaysInOrder[j].close === ident.close &&
        holidaysInOrder[j].note === ident.note;
      if (!sameShape) break;
      end = current;
      j += 1;
    }
    const sameMonth = start.month === end.month && start.year === end.year;
    let label: string;
    if (j - i === 1) {
      label = `${start.day} ${MONTHS[start.month - 1]}`;
    } else if (sameMonth) {
      label = start.day === end.day ? `${start.day} ${MONTHS[start.month - 1]}` : `${start.day}–${end.day} ${MONTHS[start.month - 1]}`;
    } else {
      // spans months (e.g. 31 December → 1 January)
      label = `${start.day} ${MONTHS[start.month - 1]} – ${end.day} ${MONTHS[end.month - 1]}`;
    }
    rows.push({ label, closed: ident.closed, open: ident.open, close: ident.close, note: ident.note });
    i = j;
  }
  return rows;
}

function timeText(closed: boolean, open: string | null, close: string | null): string {
  if (closed) return "Closed";
  if (open && close) return `${open} – ${close}`;
  return "Open";
}

export async function ChristmasHours({ dark = false, className = "" }: { dark?: boolean; className?: string }) {
  const holidays = await getChristmasHolidays().catch(() => [] as HolidayHour[]);
  const rows = groupChristmasRows(holidays);
  if (rows.length === 0) return null;
  return (
    <div
      className={`mt-4 rounded-xl p-4 text-sm ${
        dark ? "bg-cream/5 ring-1 ring-cream/10" : "bg-white ring-1 ring-sand"
      } ${className}`}
    >
      <p className={`flex items-center gap-2 font-serif text-lg font-semibold ${dark ? "text-gold-light" : "text-jade"}`}>
        <CalendarDays aria-hidden="true" className="h-4 w-4" />
        Christmas &amp; New Year hours
      </p>
      <p className={`mt-1 text-xs leading-relaxed ${dark ? "text-cream/60" : "text-charcoal/60"}`}>
        These dates supersede the regular weekly pattern.
      </p>
      <dl className={`mt-3 divide-y ${dark ? "divide-cream/10" : "divide-sand"}`}>
        {rows.map((row, index) => (
          <div key={index} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
            <dt className={`font-medium ${dark ? "text-cream/85" : "text-charcoal/85"}`}>
              {row.label}
              {row.note ? (
                <span className={`ml-1 text-xs ${dark ? "text-cream/55" : "text-charcoal/50"}`}>— {row.note}</span>
              ) : null}
            </dt>
            <dd
              className={`font-semibold ${
                row.closed ? (dark ? "text-rose-300" : "text-chili") : dark ? "text-gold-light" : "text-jade"
              }`}
            >
              {timeText(row.closed, row.open, row.close)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
