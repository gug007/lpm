import { Bot, Clock3, Mic, Smartphone, Zap, type LucideIcon } from "lucide-react";
import { originLabel } from "../../conversation/promptOrigin";
import type { PromptOrigin, PromptVia } from "../../conversation/types";

const ICONS: Record<PromptVia, LucideIcon> = {
  phone: Smartphone,
  automation: Zap,
  later: Clock3,
  dictated: Mic,
  claude: Bot,
};

// Where a prompt lpm typed in came from, beside its time.
export function ConversationPromptOrigin({ origin }: { origin: PromptOrigin }) {
  const Icon = ICONS[origin.via];
  return (
    <span className="flex min-w-0 items-center gap-1">
      <Icon size={11} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{originLabel(origin)}</span>
    </span>
  );
}
