// What happened to the conversation itself: interrupted, compacted.
export function ConversationNotice({ text }: { text: string }) {
  return <p className="text-center text-xs text-[var(--text-muted)]">{text}</p>;
}
