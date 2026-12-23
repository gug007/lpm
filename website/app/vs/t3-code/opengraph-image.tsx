import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "A T3 Code alternative that keeps the agent's own terminal.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["A T3 Code alternative that keeps", "the agent's own terminal."],
    subline:
      "Claude Code and Codex as they are, a chat view when you want one, and your dev servers running beside them.",
    eyebrow: "lpm vs T3 Code",
  });
}
