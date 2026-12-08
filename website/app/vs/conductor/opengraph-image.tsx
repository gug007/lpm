import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "A Conductor alternative that runs on Windows and Linux too, and starts your dev servers.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: [
      "A Conductor alternative",
      "for Mac, Windows and Linux,",
      "with the dev servers built in.",
    ],
    subline:
      "A worktree or full copy per agent, services with a port check, and a free phone app. MIT, no paid tier.",
    eyebrow: "Conductor alternative · Mac, Windows, Linux",
  });
}
