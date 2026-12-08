import { APP_WINDOW } from "@/lib/og-app-window";
import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "lpm desktop app. Run your dev servers and coding agents in one window.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Run dev servers", "and coding agents", "in one window."],
    subline: "Start a project in one click and see which agent needs you.",
    eyebrow: "Free and open source",
    image: APP_WINDOW,
  });
}
