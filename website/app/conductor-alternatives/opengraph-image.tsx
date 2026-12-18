import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "The best Conductor alternatives for running coding agents in parallel.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["10 Conductor alternatives", "for coding agents, compared."],
    subline:
      "Pane, T3 Code, Paseo, Orca, Paradev, Emdash, Nimbalyst, cmux, Claude Squad and lpm, on platforms, price, license and phone apps.",
    eyebrow: "Conductor alternatives · 2026",
  });
}
