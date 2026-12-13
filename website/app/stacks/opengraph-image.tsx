import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "Add a folder and lpm works out how to run it: the dev servers, workers and ports for Next.js, Django, Rails and more.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Add a folder.", "lpm works out how to run it."],
    subline:
      "The exact config lpm writes for Next.js, Vite, Django, Rails, Laravel, Spring Boot, Go and more.",
    eyebrow: "Stacks",
  });
}
