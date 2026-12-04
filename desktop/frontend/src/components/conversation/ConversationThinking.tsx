import { ConversationMarkdown } from "./ConversationMarkdown";
import { useStepLine } from "./stepLine";

// A thought's words, opened under its line.
export function ConversationThinking({ text }: { text: string }) {
  const plain = useStepLine();
  return (
    <div
      className={`border-l-2 border-[var(--border)] pl-3 text-[13px] text-[var(--text-secondary)] ${plain ? "mb-1.5 ml-[9px] mt-0.5" : "mx-3 mb-3"}`}
    >
      <ConversationMarkdown text={text} />
    </div>
  );
}
