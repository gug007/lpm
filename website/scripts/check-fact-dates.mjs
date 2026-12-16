import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Warns, without failing the build, about facts on other tools that were last
// read from their source more than 30 days ago. Re-read the sources, fix what
// has changed, then move the date forward in the same change.
//
//   node scripts/check-fact-dates.mjs

const MAX_AGE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const websiteDir = fileURLToPath(new URL("../", import.meta.url));

const DATE =
  /\b(checked|iso|reviewedIso|[A-Z_]*(?:CHECKED|REVIEWED)[A-Z_]*)\s*(?::|=)\s*"(\d{4}-\d{2}-\d{2})"/g;

const files = ["app", "components", "lib"].flatMap((dir) =>
  readdirSync(join(websiteDir, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name)),
);

const stale = files
  .flatMap((file) => {
    const text = readFileSync(file, "utf8");
    return [...text.matchAll(DATE)].map(({ index, 2: date }) => ({
      where: `${relative(websiteDir, file)}:${text.slice(0, index).split("\n").length}`,
      date,
      age: Math.floor((Date.now() - Date.parse(date)) / DAY_MS),
    }));
  })
  .filter(({ age }) => age > MAX_AGE_DAYS)
  .sort((a, b) => b.age - a.age);

if (stale.length > 0) {
  console.warn(
    `Facts last checked more than ${MAX_AGE_DAYS} days ago:\n` +
      stale
        .map(({ where, date, age }) => `  ${where}  ${date}, ${age} days`)
        .join("\n"),
  );
} else {
  console.log(`Facts: all checked in the last ${MAX_AGE_DAYS} days.`);
}
