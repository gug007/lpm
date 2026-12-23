import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "A Ghostty alternative for Windows, Mac and Linux.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["A Ghostty alternative for", "Windows, Mac and Linux."],
    subline:
      "Ghostty is a great place to type. lpm starts the project around it: servers, ports, and a tab for every agent.",
    eyebrow: "lpm vs Ghostty",
  });
}
