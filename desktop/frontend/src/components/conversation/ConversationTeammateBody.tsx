import { ConversationMarkdown } from "./ConversationMarkdown";

// What a teammate wrote: why it stopped, in red, or its message as written.
export function ConversationTeammateBody({
  text,
  failed,
  className,
}: {
  text: string;
  failed: boolean;
  className: string;
}) {
  if (failed) return <p className="select-text break-words text-[13px] text-[var(--accent-red-text)]">{text}</p>;
  return (
    <div className={className}>
      <ConversationMarkdown text={text} />
    </div>
  );
}
