export const IST_TIMEZONE = "Asia/Kolkata";

const istPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: IST_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Formats any Date as YYYY-MM-DD in Asia/Kolkata (IST, UTC+05:30).
 * Never uses UTC `.toISOString().split("T")[0]` which shifts post-midnight IST dates back 1 day.
 */
export function formatDateKeyIST(date: Date = new Date()): string {
  const parts = istPartsFormatter.formatToParts(date);
  let year = "";
  let month = "";
  let day = "";
  for (const part of parts) {
    if (part.type === "year") year = part.value;
    if (part.type === "month") month = part.value;
    if (part.type === "day") day = part.value;
  }
  return `${year}-${month}-${day}`;
}

/**
 * Returns today's YYYY-MM-DD date string in Asia/Kolkata.
 */
export function getTodayIST(now: Date = new Date()): string {
  return formatDateKeyIST(now);
}

/**
 * Returns the current YYYY-MM calendar month string in Asia/Kolkata.
 */
export function getCurrentMonthIST(now: Date = new Date()): string {
  return formatDateKeyIST(now).slice(0, 7);
}

/**
 * Returns canonical start and end dates for a YYYY-MM month string using IST defaults
 * and calendar-exact UTC month-end calculation.
 */
export function getMonthRangeIST(
  monthParam?: string | null,
  now: Date = new Date()
): {
  month: string;
  startDate: string;
  endDate: string;
  year: number;
  monthNum: number;
} {
  let month = monthParam?.trim() || "";
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  const parsedMonth = match ? Number(match[2]) : NaN;
  if (!match || Number.isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    month = getCurrentMonthIST(now);
  }

  const [year, monthNum] = month.split("-").map(Number);
  const startDate = `${month}-01`;
  const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const endDate = `${month}-${String(lastDay).padStart(2, "0")}`;

  return { month, startDate, endDate, year, monthNum };
}
