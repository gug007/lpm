import { MessageMarkdown } from "../../MessageMarkdown";

// What an agent wrote under its question, formatted like its messages and a
// little smaller: this is what gets read before the answer.
export function JobAskDetails({ text }: { text: string }) {
  return (
    <div className="mt-1.5 max-h-[40vh] overflow-y-auto break-words leading-[1.5] [&>.markdown-body]:text-[13px] [&>.markdown-body]:text-[var(--text-secondary)]">
      <MessageMarkdown text={text} />
    </div>
  );
}
