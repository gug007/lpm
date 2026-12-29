import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "The best apps to run multiple coding agents, compared.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["The best apps to run", "multiple coding agents."],
    subline:
      "lpm, Orca, T3 Code, Conductor, cmux, Herdr, Pane, Paseo, Warp and Claude Squad, on platforms, worktrees, alerts, phone apps and price.",
    eyebrow: "Coding agent apps · 2027",
  });
}
