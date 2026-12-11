/** Show numeric dates in day/month/year order without changing stored calendar keys. */
export function formatDisplayDate(value: string | Date | null | undefined): string {
  if (value == null || value === "") return "";
  if (typeof value === "string") {
    const text = value.trim();
    const iso = /^(\d{4})[-/](\d{2})[-/](\d{2})(?:$|T)/.exec(text);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    return text.replace(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/, (_, day: string, month: string, year: string) =>
      `${day.padStart(2, "0")}/${month.padStart(2, "0")}/${year}`);
  }
  if (Number.isNaN(value.getTime())) return "";
  return `${String(value.getDate()).padStart(2, "0")}/${String(value.getMonth() + 1).padStart(2, "0")}/${value.getFullYear()}`;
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

const numericDateInText = /\b(?:\d{4}[-/](?:0[1-9]|1[0-2])[-/](?:0[1-9]|[12]\d|3[01])|(?:0?[1-9]|[12]\d|3[01])[-/](?:0?[1-9]|1[0-2])[-/]\d{4})(?=\b|T\d{2}:)/g;

export function formatDateKeysInText(value: string): string {
  return value.replace(numericDateInText, date => formatDisplayDate(date));
}

export function formatLongDatesInText(text: string): string {
  return text.replace(numericDateInText, value => {
    const [day, month, year] = formatDisplayDate(value).split("/");
    return formatLongDisplayDate(new Date(`${year}-${month}-${day}T12:00:00`)) || value;
  });
}
