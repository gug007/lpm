import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt =
  "lpm, a Claude Code and Codex usage monitor: live 5-hour and weekly limits with pace, and tokens and estimated cost by project.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Claude Code & Codex", "usage monitor."],
    subline:
      "How much of your 5-hour and weekly limits is left, with pace, plus tokens by project and session, and a prompt sent at reset. Free and open source.",
    eyebrow: "Free, open-source desktop app",
  });
}
