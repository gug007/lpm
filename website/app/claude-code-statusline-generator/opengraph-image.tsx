import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "Claude Code statusline generator: pick items, preview the line and copy a ready script. Codex config too.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Claude Code", "statusline generator"],
    subline:
      "Pick model, context, 5-hour and weekly usage, cost and Git branch, preview it, and copy a ready script. Codex config too.",
    eyebrow: "Free statusline generator",
    platform: "Free · runs in your browser",
  });
}
