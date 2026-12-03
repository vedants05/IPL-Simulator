import { readFile } from "node:fs/promises";
import { join } from "node:path";

let bundledStaff: Promise<any> | undefined;

/** Bundled public game data only; never used by the hosted website. */
export async function readDesktopData(name: "players" | "teams" | "staff" | "retentions") {
  if (process.env.IPL_DESKTOP !== "1" || !process.env.IPL_DESKTOP_DATA) return null;
  const read = () => readFile(join(process.env.IPL_DESKTOP_DATA!, `${name}.json`), "utf8").then(raw => JSON.parse(raw));
  if (name !== "staff") return read();
  // Every individual coach route uses the same read-only packaged directory.
  return bundledStaff ??= read().catch(error => { bundledStaff = undefined; throw error; });
}
