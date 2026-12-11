import { APP_SEARCH_NAME } from "@/lib/app-facts";
import { APP_WINDOW } from "@/lib/og-app-window";
import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = `${APP_SEARCH_NAME}: run AI coding agents in parallel, next to your dev servers.`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Run AI coding agents", "in parallel, next to", "your dev servers."],
    subline: "Start a project in one click and see which agent needs you.",
    eyebrow: "Free and open source",
    image: APP_WINDOW,
  });
}
