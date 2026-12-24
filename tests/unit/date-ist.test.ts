import { describe, it, expect } from "vitest";
import {
  formatDateKeyIST,
  getCurrentMonthIST,
  getMonthRangeIST,
  getTodayIST,
} from "@/lib/date";

describe("IST Calendar & Date Utilities", () => {
  it("converts post-midnight IST instants (19:00 UTC) into the next IST calendar date", () => {
    // 2026-12-24 19:00 UTC === 2026-12-25 00:30 IST (+05:30)
    const utcEvening = new Date("2026-12-24T19:00:00.000Z");
    expect(formatDateKeyIST(utcEvening)).toBe("2026-12-25");
    expect(getTodayIST(utcEvening)).toBe("2026-12-25");
    expect(getCurrentMonthIST(utcEvening)).toBe("2026-12");
  });

  it("handles month rollover cleanly across IST midnight on 31st/1st", () => {
    // 2026-03-31 19:00 UTC === 2026-04-01 00:30 IST
    const istAprilFirst = new Date("2026-03-31T19:00:00.000Z");
    expect(getTodayIST(istAprilFirst)).toBe("2026-04-01");
    expect(getCurrentMonthIST(istAprilFirst)).toBe("2026-04");
  });

  it("computes exact first and last calendar days without UTC off-by-one shifts", () => {
    expect(getMonthRangeIST("2026-03")).toEqual({
      month: "2026-03",
      startDate: "2026-03-01",
      endDate: "2026-03-31",
      year: 2026,
      monthNum: 3,
    });

    // Non-leap February
    expect(getMonthRangeIST("2026-02")).toEqual({
      month: "2026-02",
      startDate: "2026-02-01",
      endDate: "2026-02-28",
      year: 2026,
      monthNum: 2,
    });

    // Leap February
    expect(getMonthRangeIST("2024-02")).toEqual({
      month: "2024-02",
      startDate: "2024-02-01",
      endDate: "2024-02-29",
      year: 2024,
      monthNum: 2,
    });
  });

  it("falls back to current IST month when monthParam is invalid or empty", () => {
    const instant = new Date("2026-07-31T20:00:00.000Z"); // 2026-08-01 01:30 IST
    const range = getMonthRangeIST("invalid", instant);
    expect(range.month).toBe("2026-08");
    expect(range.startDate).toBe("2026-08-01");
    expect(range.endDate).toBe("2026-08-31");
  });

  it("handles Dec 31 evening UTC rolling over to New Year Jan 1 IST", () => {
    const newYearIST = new Date("2026-12-31T19:00:00.000Z"); // 2027-01-01 00:30 IST
    expect(getTodayIST(newYearIST)).toBe("2027-01-01");
    expect(getCurrentMonthIST(newYearIST)).toBe("2027-01");
    expect(getMonthRangeIST(undefined, newYearIST)).toEqual({
      month: "2027-01",
      startDate: "2027-01-01",
      endDate: "2027-01-31",
      year: 2027,
      monthNum: 1,
    });
  });
});
