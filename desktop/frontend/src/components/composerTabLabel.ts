import { isImagePath } from "../composerValue";
import { basename } from "../path";
import { splitByImageTokens } from "./composerEditor";

// A prepared prompt in a line: its words, or what's attached when it has none.
export function previewLabel(text: string, attachments: Map<number, string>): string {
  const segments = splitByImageTokens(text);
  const textOnly = segments
    .filter((s) => s.image === null)
    .map((s) => s.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  if (textOnly) return textOnly;
  for (const s of segments) {
    if (s.image === null) continue;
    const path = attachments.get(s.image);
    if (path && !isImagePath(path)) return basename(path);
  }
  return segments.some((s) => s.image !== null) ? "Image" : "";
}
