import { useContext, type ReactNode } from "react";
import { CALLOUT_LOOKS, CalloutHangContext } from "./calloutLooks";
import { CALLOUT_LABEL, type CalloutKind } from "./remarkCallouts";

// A note, tip or warning the words call out: its icon beside its first line,
// its kind's name in its colour leading the words, and no box around it.
export function MessageCallout({ kind, children }: { kind: CalloutKind; children: ReactNode }) {
  const hang = useContext(CalloutHangContext);
  const { Icon, tone } = CALLOUT_LOOKS[kind];
  return (
    <aside role="note" aria-label={CALLOUT_LABEL[kind]} className={`relative my-1 ${hang ? "" : "pl-[22px]"}`}>
      <Icon
        size={14}
        aria-hidden="true"
        className={`absolute top-[0.3em] ${hang ? "-left-[22px]" : "left-0"} ${tone}`}
      />
      {children}
    </aside>
  );
}
