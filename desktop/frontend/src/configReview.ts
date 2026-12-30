import YAML from "yaml";
import { lineChanges } from "./lineDiff";

function parse(text: string): unknown {
  try {
    return YAML.parse(text);
  } catch {
    return undefined;
  }
}

// The keys every project's config starts with, which a generated one keeps.
const IDENTITY_KEYS = new Set(["name", "root"]);

// Whether `config` holds anything of the user's that a generated config would
// replace: more than the project's identity, or text that isn't YAML at all.
export function holdsConfig(config: string): boolean {
  const parsed = parse(config);
  if (parsed === undefined) return config.trim() !== "";
  if (!parsed || typeof parsed !== "object") return false;
  return Object.keys(parsed).some((key) => !IDENTITY_KEYS.has(key));
}

function splitLines(text: string): string[] {
  if (text === "") return [];
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

// Lines added and removed going from `before` to `after`, by their longest
// common run of lines.
export function lineDiffStats(before: string, after: string): { added: number; removed: number } {
  const changes = lineChanges(splitLines(before), splitLines(after));
  return {
    added: changes.reduce((n, c) => n + c.end - c.start, 0),
    removed: changes.reduce((n, c) => n + c.to - c.from, 0),
  };
}
