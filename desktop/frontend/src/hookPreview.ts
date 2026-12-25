import { joinAbs, relTo } from "./path";

/** A line the folded hook output shows. */
export interface PreviewLine {
  text: string;
  /** Names the file the lines under it are about. */
  file: boolean;
}

/** What a hook's paths are read against: the project's folder and the files in
 *  the commit, by their paths inside it. */
export interface HookPlace {
  root: string;
  files: string[];
}

const PREVIEW_FINDINGS = 6;

// lint-staged's and listr's progress rows, and a hook manager's own exit line.
const NOISE = /^\s*(\[(STARTED|COMPLETED|SKIPPED|SUCCESS|TITLE)\]|husky - |hint: )/;
const FINDING = /error|warning|✖|×|failed|\d+:\d+/i;
// The check that failed and how much it found, which the headline above the
// output already says.
const SAID =
  /^\s*(\[FAILED\]|[✖×]\s.*(:|\[FAILED\])\s*$|[✖×]\s+(found )?\d+ problems?\b)|^\S.*\.{3,}.*Failed$|^Found \d+ errors?\b/;
// "  12:7  error  …": eslint's and stylelint's rows, under their file's line.
const UNDER_FILE = /^\s+\d+:\d+\s/;
const INDENTED = /^\s+\S/;
const PATH_LIKE = /[\\/]|\.\w+$/;

/** For each line, the one above it naming the file it's about, or -1. */
function fileLinesAbove(lines: string[]): number[] {
  let current = -1;
  return lines.map((line, i) => {
    if (INDENTED.test(line)) return UNDER_FILE.test(line) ? current : -1;
    current = PATH_LIKE.test(line) && !NOISE.test(line) && !SAID.test(line) ? i : -1;
    return -1;
  });
}

/** `path` inside the project. On an SSH host the project is in a folder this
 *  computer doesn't know, so there the commit's own files say which one it is. */
function insideProject(path: string, { root, files }: HookPlace): string {
  const full = joinAbs(root, path);
  const inside = relTo(full, root);
  if (inside !== full) return inside;
  const slashed = path.replace(/\\/g, "/");
  return files.find((file) => slashed.endsWith(`/${file}`)) ?? path;
}

/** The lines the folded output shows: the ones that report something, each
 *  under its file's line, else the last few. */
export function outputPreview(output: string, place: HookPlace): PreviewLine[] {
  const lines = output.split("\n");
  const shown = lines.map((line) => line.trim() !== "" && !NOISE.test(line));
  const fileOf = fileLinesAbove(lines);
  const fileLines = new Set(fileOf);
  const findings = lines.flatMap((line, i) =>
    shown[i] && FINDING.test(line) && !SAID.test(line) && !fileLines.has(i) ? [i] : [],
  );
  if (findings.length === 0) {
    const rest = lines.filter((_, i) => shown[i]);
    return rest.slice(-PREVIEW_FINDINGS).map((text) => ({ text, file: false }));
  }
  let current = -1;
  return findings.slice(0, PREVIEW_FINDINGS).flatMap((i) => {
    const row = { text: lines[i], file: false };
    const above = fileOf[i];
    if (above === -1 || above === current) return [row];
    current = above;
    return [{ text: insideProject(lines[above].trim(), place), file: true }, row];
  });
}

export function outputLineCount(output: string): number {
  return output ? output.split("\n").length : 0;
}
