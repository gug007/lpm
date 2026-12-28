import type { ReactNode } from "react";
import { ArrowUp } from "lucide-react";
import { itemClass } from "../MessageMarkdown";
import { Tooltip } from "../ui/Tooltip";
import { useConversationScope } from "./conversationScope";
import { useNextStep } from "./nextStepsFound";

// A next step the reply ends on, with a button after its words that puts it in
// the composer, to change or send. It shows while the item is pointed at or focused.
export function ConversationFollowUp({
  text,
  node,
  className,
  children,
}: {
  text: string;
  node: unknown;
  className?: string;
  children: ReactNode;
}) {
  const { edit } = useConversationScope();
  useNextStep(text);
  return (
    <li className={`group/follow ${itemClass(className, node)}`}>
      {children}
      <span data-find-skip className="ml-1.5 inline-flex align-[-4px]">
        <Tooltip content="Put in the composer" side="top" delay={300}>
          <button
            type="button"
            aria-label={`Ask: ${text}`}
            onClick={() => edit(text)}
            className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--bg-primary)] opacity-0 transition-opacity focus-visible:opacity-100 group-hover/follow:opacity-100"
          >
            <ArrowUp size={12} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </Tooltip>
      </span>
    </li>
  );
}
