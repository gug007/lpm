import { Image } from "lucide-react";
import type { OwnWords } from "../conversation/ownWords";
import { platform, type Platform } from "../platform";
import { ATTACH_KINDS } from "./attachKinds";
import type { SupportChat } from "./supportChatStore";
import { reportStart } from "./supportPrompt";

const SYSTEM: Record<Platform, string> = { macos: "macOS", linux: "Linux", windows: "Windows" };

const MARK = /\[Image #(\d+)\]/g;

// A picture's mark goes from either end of the words, where only the chip is
// needed; one between them stays, called what its chip is.
function written(report: string): string {
  return report
    .trim()
    .replace(/^(?:\[Image #\d+\]\s*)+|(?:\s*\[Image #\d+\])+$/g, "")
    .replace(MARK, "Image $1");
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

// The first message with this report in it: not one it was edited into. A long
// one arrives cut, maybe within the report.
function holds(text: string, report: string): boolean {
  const start = reportStart(text);
  if (start === null) return false;
  const said = `${oneLine(report)} `;
  const sent = `${oneLine(text.slice(start))} `;
  return sent.startsWith(said) || (sent.length < said.length && said.startsWith(sent.trimEnd()));
}

/** The report as the user wrote it, what they attached, and what lpm sent with
 *  it, for the chat to show in place of the agent's whole first message. */
export function supportOwnWords({ report, images, attachments }: Pick<SupportChat, "report" | "images" | "attachments">): OwnWords {
  return {
    text: images.length ? written(report) : report.trim(),
    attached: [
      ...images.map(({ token, path }) => ({ id: `image-${token}`, icon: Image, label: `Image ${token}`, path })),
      ...attachments.map(({ id, kind, label, path }) => ({ id, icon: ATTACH_KINDS[kind].icon, label, path })),
    ],
    sentWith: `Sent with your version, ${SYSTEM[platform]} and what support may do`,
    isIn: (text) => holds(text, report),
  };
}
