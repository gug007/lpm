import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "Run your Procfile with a tab for every line: an alternative to Foreman, Overmind and PM2 for local development.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Run your Procfile", "with a tab for every line"],
    subline:
      "Every Foreman, Overmind and PM2 command next to its lpm one, and when to keep the tool you have.",
    eyebrow: "For Foreman, Overmind and PM2 users",
  });
}
