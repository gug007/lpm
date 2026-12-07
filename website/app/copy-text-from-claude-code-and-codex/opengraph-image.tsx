import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "lpm: copy text from Claude Code and Codex, and paste it clean.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Copy text from", "Claude Code and Codex,", "and paste it clean."],
    subline:
      "No stray line breaks, no indents, no broken commands: lpm's chat view has Copy under every reply, on every code block and on every command.",
    eyebrow: "Copy from Claude Code & Codex",
  });
}
