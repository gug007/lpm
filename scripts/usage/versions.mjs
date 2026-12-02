// Which release was the newest on a day, and who was on it.
import { apart } from "./dates.mjs";

const SHOWN = 4;
// A version that has been out this many days is a week or more behind.
export const BEHIND = 7;
const isRelease = (version) => /^\d+\.\d+\.\d+$/.test(version);

// Newest last; a prerelease comes before its release.
export function compareVersions(a, b) {
  const [left, right] = [a, b].map((v) => v.split("-")[0].split(".").map(Number));
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] - right[i];
  const [pre, other] = [a, b].map((v) => v.split("-").slice(1).join("-"));
  if (!pre || !other) return Number(!pre) - Number(!other);
  return pre.localeCompare(other, "en", { numeric: true });
}

// The tagged releases, with any release seen in use whose tag isn't fetched here.
export function releaseList(tags, versions) {
  const list = new Map(tags.map((tag) => [tag.version, { ...tag, tagged: true }]));
  for (const { version, day } of versions) {
    if (!isRelease(version)) continue;
    const known = list.get(version);
    if (!known) list.set(version, { version, day, tagged: false });
    else if (!known.tagged && day < known.day) known.day = day;
  }
  return [...list.values()].sort((a, b) => compareVersions(a.version, b.version));
}

export function newestOn(releases, day) {
  return releases.filter((release) => release.day <= day).at(-1)?.version;
}

export function releaseBefore(releases, newest) {
  return newest && releases.filter((r) => compareVersions(r.version, newest) < 0).at(-1)?.version;
}

// How long a version had been out on `day`, read from its release.
export function daysOut(releases, version, day) {
  const release = releases.find((r) => r.version === version);
  return release ? apart(release.day, day) : null;
}

function age(days, day, today, older) {
  if (days == null) return { age: "", old: false };
  const said = days <= 0 && !older ? (day === today ? "out today" : "out that day") : `${days}${older ? "+" : ""} ${days === 1 && !older ? "day" : "days"} old`;
  return { age: said, old: days >= BEHIND };
}

// The versions of one day, newest first, each with how long it had been out,
// and the rest added up under the newest of them.
export function versionRows(rows, releases, newest, day, today) {
  const before = releaseBefore(releases, newest);
  const kind = (version) => (newest && compareVersions(version, newest) >= 0 ? "newest" : version === before ? "prev" : "older");
  const list = rows.map(({ version, n }) => ({ name: `v${version}`, n, kind: kind(version), version }));
  if (newest && list.length && !list.some((row) => row.version === newest)) list.push({ name: `v${newest}`, n: 0, kind: "newest", version: newest });
  list.sort((a, b) => compareVersions(b.version, a.version));
  const row = ({ version, ...rest }, older) => ({ ...rest, newest: version === newest, ...age(daysOut(releases, version, day), day, today, older) });
  const out = list.slice(0, SHOWN).map((r) => row(r, false));
  const rest = list.slice(SHOWN);
  if (rest.length === 1) out.push(row(rest[0], false));
  else if (rest.length) out.push({ ...row(rest[0], true), name: `${rest[0].name} or older`, n: rest.reduce((sum, r) => sum + r.n, 0), kind: "older" });
  return out;
}
