import { CALLOUT_LOOKS } from "./calloutLooks";
import { CALLOUT_LABEL, type CalloutKind } from "./remarkCallouts";

// A callout's kind, by name, at the start of its words. The colon is there for
// copying and screen readers, not to see.
export function MessageCalloutLabel({ kind }: { kind: CalloutKind }) {
  return (
    <strong className={`font-semibold ${CALLOUT_LOOKS[kind].tone}`}>
      {CALLOUT_LABEL[kind]}
      <span className="sr-only">:</span>
    </strong>
  );
}
