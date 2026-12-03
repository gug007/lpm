import { gapLabel } from "../../conversation/rows";
import { ConversationRule } from "./ConversationRule";

// Above a prompt sent over an hour after what came before it.
export function ConversationGap({ hours }: { hours: number }) {
  return <ConversationRule label={gapLabel(hours)} faint />;
}
