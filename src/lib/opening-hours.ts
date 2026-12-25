import type { HolidayHour } from "./business/settings-model";
import { hoursFor, londonNow, toMinutes } from "./hours";

/**
 * True while the restaurant is open right now. Honoured holiday hours when given
 * (e.g. a closed Christmas date, or a reduced-hours holiday); otherwise falls back
 * to the weekly OPENING_HOURS in site.ts.
 */
export function isRestaurantOpenNow(at: Date = new Date(), holidays: HolidayHour[] = []) {
  const now = londonNow(at);
  const hours = hoursFor(now.date, holidays);
  if (!hours) return false;
  return now.minutes >= toMinutes(hours.open) && now.minutes < toMinutes(hours.close);
}
