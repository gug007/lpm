import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "lpm: answer Claude Code and Codex from your Apple Watch.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Answer Claude Code", "and Codex from", "your Apple Watch."],
    subline:
      "Allow or deny a command, pick a choice, reply when a turn finishes, or start new work by voice, while your agents keep running on your computer.",
    eyebrow: "AI agents on Apple Watch",
  });
}
