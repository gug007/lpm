import type { CommandMap } from "../backend";
import type { ChatPin } from "../../conversation/chatPins";
import { plainText } from "../../conversation/plainText";

const kept = new Map<string, ChatPin[]>();
const NONE: ChatPin[] = [];

/** A sample session's pins: another list each time they change. */
export const demoPins = (sessionId: string) => kept.get(sessionId) ?? NONE;

const str = (value: unknown) => (typeof value === "string" ? value : "");

export const chatPinCommands: CommandMap = {
  agent_conversation_pin: (args) => {
    const id = str(args.item);
    const at = typeof args.at === "number" ? args.at : undefined;
    const [label = "Message", ...rest] = str(args.text).split("\n").map(plainText).filter(Boolean);
    const others = demoPins(str(args.sessionId)).filter((pin) => pin.id !== id);
    const pins = [...others, { id, at, label, preview: rest.join(" ").slice(0, 160) }];
    kept.set(str(args.sessionId), pins.sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity)));
    return structuredClone(demoPins(str(args.sessionId)));
  },
  agent_conversation_unpin: (args) => {
    const pins = demoPins(str(args.sessionId)).filter((pin) => pin.id !== str(args.item));
    kept.set(str(args.sessionId), pins);
    return structuredClone(pins);
  },
};
