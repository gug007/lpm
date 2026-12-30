import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "The best terminal for Claude Code on Windows, nine compared.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["The best terminal for", "Claude Code on Windows."],
    subline:
      "Windows Terminal, Intelligent Terminal, Warp, WezTerm, Pane, Orca, Herdr, T3 Code and lpm, on alerts, WSL, ARM and dev servers.",
    eyebrow: "Claude Code on Windows · 2027",
    platform: "lpm is free · Windows 11 beta",
  });
}
