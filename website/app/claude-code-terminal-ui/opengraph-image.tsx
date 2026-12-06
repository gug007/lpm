import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "lpm: a better UI for Claude Code and Codex, right in your terminal.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["A better UI for", "Claude Code and Codex,", "right in your terminal."],
    subline:
      "lpm shows the Claude Code or Codex session you run in the terminal as a chat: steps on one line, diffs a click away, Copy under every reply.",
    eyebrow: "Claude Code & Codex terminal UI",
  });
}
