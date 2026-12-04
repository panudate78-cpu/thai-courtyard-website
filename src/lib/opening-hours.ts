import { londonNow } from "./hours";

export function isRestaurantOpenNow(at: Date = new Date()) {
  const now = londonNow(at);
  // OPENING_HOURS Tue(2)-Sat(6) 12:00-21:00, Sun/Mon closed
  const dow = (() => {
    const [y, m, d] = now.date.split("-").map(Number);
    return new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1)).getUTCDay();
  })();
  const openMin = 12 * 60;
  const closeMin = 21 * 60;
  const isCorrectDay = dow >= 2 && dow <= 6;
  const isCorrectTime = now.minutes >= openMin && now.minutes < closeMin;
  return isCorrectDay && isCorrectTime;
}
