import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "The best terminal for Mac: eight free apps compared.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["The best terminal for Mac:", "eight free apps compared."],
    subline:
      "Ghostty, iTerm2, Warp, WezTerm, Kitty, Alacritty, Terminal.app and lpm: who each one suits and what it costs.",
    eyebrow: "2026 comparison",
    platform: "Checked December 2026",
  });
}
