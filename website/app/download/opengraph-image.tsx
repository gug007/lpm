import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "Download lpm for macOS, Windows and Linux: builds, install steps and checksums.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: "Download lpm",
    subline:
      "For Mac, Windows 11 and x86-64 Linux, with install steps, checksums and older versions.",
  });
}
