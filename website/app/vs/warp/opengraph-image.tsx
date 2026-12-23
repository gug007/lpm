import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "A Warp alternative that starts your whole project.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["A Warp alternative that", "starts your whole project."],
    subline:
      "Dev servers found for you, a tab for each agent, and no account. Free on macOS, Windows and Linux.",
    eyebrow: "lpm vs Warp",
  });
}
