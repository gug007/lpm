import { createContext } from "react";
import { Info, Lightbulb, MessageSquareWarning, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import type { CalloutKind } from "./remarkCallouts";

export const CALLOUT_LOOKS: Record<CalloutKind, { Icon: LucideIcon; tone: string }> = {
  note: { Icon: Info, tone: "text-[var(--accent-blue-text)]" },
  tip: { Icon: Lightbulb, tone: "text-[var(--accent-green-text)]" },
  important: { Icon: MessageSquareWarning, tone: "text-[var(--accent-purple-text)]" },
  warning: { Icon: TriangleAlert, tone: "text-[var(--accent-amber-text)]" },
  caution: { Icon: OctagonAlert, tone: "text-[var(--accent-red-text)]" },
};

export const isCalloutKind = (value: unknown): value is CalloutKind =>
  typeof value === "string" && value in CALLOUT_LOOKS;

// Where the words have room to their left, as an agent's reply in its column
// does, a callout's icon hangs there and its words line up with the paragraphs
// around them; elsewhere they step in to make room for it.
export const CalloutHangContext = createContext(false);
