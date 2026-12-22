import { unstable_cache } from "next/cache";
import { getBusinessSettings } from "./settings-store";
import type { HolidayHour } from "./settings-model";

/**
 * Cached Christmas-season holiday rows, shared across public pages.
 * Keyed by the "settings" tag so admin saves revalidate it instantly.
 */
export const getChristmasHolidays = unstable_cache(
  async (): Promise<HolidayHour[]> => {
    try {
      const settings = await getBusinessSettings();
      return settings.holidayHours;
    } catch {
      return [];
    }
  },
  ["christmas-holidays"],
  { revalidate: 60, tags: ["settings"] },
);
