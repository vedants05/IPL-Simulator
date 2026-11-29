/** Format a calendar date for display. Stored date keys remain YYYY-MM-DD. */
export function formatDisplayDate(value: string | Date | null | undefined): string {
  if (value == null || value === "") return "";
  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
    if (match) return `${match[3]}-${match[2]}-${match[1]}`;
    return value;
  }
  if (Number.isNaN(value.getTime())) return "";
  return `${String(value.getDate()).padStart(2, "0")}-${String(value.getMonth() + 1).padStart(2, "0")}-${value.getFullYear()}`;
}

/** Written calendar date, including the English ordinal day: 31st March 2027. */
export function formatLongDisplayDate(date: Date, { month = "long", includeYear = true }: { month?: "long" | "short"; includeYear?: boolean } = {}): string {
  if (Number.isNaN(date.getTime())) return "";
  const day = date.getDate();
  const suffix = day >= 11 && day <= 13
    ? "th"
    : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ?? "th";
  return `${day}${suffix} ${date.toLocaleDateString("en-GB", { month })}${includeYear ? ` ${date.getFullYear()}` : ""}`;
}

export function formatDisplayDateTime(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return typeof value === "string" ? formatDisplayDate(value) : "";
  return `${formatDisplayDate(date)} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function formatDateKeysInText(value: string): string {
  return value.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (dateKey) => formatDisplayDate(dateKey));
}

export function formatLongDatesInText(text: string): string {
  return text.replace(/\b(?:(\d{4})-(\d{2})-(\d{2})|(\d{2})-(\d{2})-(\d{4}))\b/g,
    (value, isoYear, isoMonth, isoDay, day, month, year) =>
      formatLongDisplayDate(new Date(`${isoYear ?? year}-${isoMonth ?? month}-${isoDay ?? day}T12:00:00`)) || value);
}
