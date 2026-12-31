import { type LeftAloneReason } from "./diskItems";
import { errorText } from "./errorText";

// Why a place couldn't be looked in, for its owner and never in the words of the tool
// or the system. Said here, as an older lpm on another computer sends its own.

const TOOLS: Record<string, string> = {
  simulators: "Xcode's tools",
  runtimes: "Xcode's tools",
  previews: "Xcode's tools",
  leftovers: "Xcode's tools",
  docker: "Docker",
  emulators: "Android's tools",
  android: "Android's tools",
  worktrees: "Git",
};

function howLong(said: string): string {
  const seconds = Number(/after (\d+) seconds?/.exec(said)?.[1]);
  if (!seconds) return "in time";
  if (seconds < 60) return `for ${seconds} seconds`;
  const minutes = Math.round(seconds / 60);
  return minutes === 1 ? "for a minute" : `for ${minutes} minutes`;
}

function whyOf(place: string, said: string): string {
  const tool = TOOLS[place.split("/")[0]!];
  if (/not connected|not configured|could not reach|connection (closed|lost)/i.test(said)) {
    return "The other computer isn't connected";
  }
  if (/no answer|tim(ed|e) ?out/i.test(said)) return `${tool ?? "It"} didn't answer ${howLong(said)}`;
  if (/aren't set up/.test(said)) return `${tool ?? "Its tools"} aren't set up`;
  if (/running programs/.test(said)) return "lpm couldn't see which programs are running";
  if (/permission denied|not permitted|access is denied/i.test(said)) return "lpm isn't allowed to look in it";
  return tool ? `${tool} answered with an error` : "It couldn't be read";
}

export const unchecked = (place: string, err: unknown): LeftAloneReason => ({
  why: whyOf(place, errorText(err)),
  inUse: false,
  unchecked: true,
});
