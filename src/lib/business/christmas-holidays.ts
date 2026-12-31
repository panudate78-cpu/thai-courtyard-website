import { unstable_cache } from "next/cache";
import { getBusinessSettings } from "./settings-store";
import type { HolidayHour } from "./settings-model";

/**
 * Cached holiday rows (all Christmas-season and other holiday dates), shared across
 * public pages, the booking form and online slot validation. Keyed by the "settings"
 * tag so admin saves revalidate it instantly.
 */
export const getHolidayHours = unstable_cache(
  async (): Promise<HolidayHour[]> => {
    try {
      const settings = await getBusinessSettings();
      return settings.holidayHours;
    } catch {
      return [];
    }
  },
  ["christmas-holidays"],
  { revalidate: 300, tags: ["settings"] },
);
