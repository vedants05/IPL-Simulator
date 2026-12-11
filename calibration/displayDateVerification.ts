import assert from "node:assert/strict";
import { formatDateKeysInText, formatDisplayDate, formatDisplayDateTime, formatLongDatesInText } from "../lib/logic/displayDate";
import { getIplAvailability, iplAvailabilityWindow, type AvailabilityPeriod } from "../lib/logic/matchAvailability";

for (const date of ["2032-02-17", "17-02-2032", "17/02/2032", "2032-02-17T23:00:00Z", new Date(2032, 1, 17)]) {
  assert.equal(formatDisplayDate(date), "17/02/2032");
}
assert.equal(formatDisplayDate(null), "");
assert.equal(formatDisplayDate("TBD"), "TBD");
assert.equal(formatDisplayDateTime(new Date(2032, 1, 17, 9, 5)), "17/02/2032 09:05");

const savedText = "2026-2027 record 10-4. From 2032-01-09 through 15-01-2032, reviewed 17/01/2032.";
const formatted = "2026-2027 record 10-4. From 09/01/2032 through 15/01/2032, reviewed 17/01/2032.";
assert.equal(formatDateKeysInText(savedText), formatted);
assert.equal(formatDateKeysInText(formatted), formatted);
assert.equal(formatLongDatesInText("21/03/2028"), "21st March 2028");
assert.equal(formatDateKeysInText("All-rounder · 2027–2028 · 175/6 · 17/50/2032"), "All-rounder · 2027–2028 · 175/6 · 17/50/2032");

const period: AvailabilityPeriod = { id: "absence", playerId: "player", season: 2032, reason: "Personal reasons", status: "confirmed", startsOn: "2032-01-09", endsOn: "2032-01-15" };
assert.equal(iplAvailabilityWindow(period), "From 09/01/2032 · through 15/01/2032");
assert.equal(getIplAvailability("player", 2032, "2032-01-15", [period]), period);
assert.equal(getIplAvailability("player", 2032, "2032-01-16", [period]), undefined);
console.log("Numeric dates, saved text, availability windows and written dates passed.");
