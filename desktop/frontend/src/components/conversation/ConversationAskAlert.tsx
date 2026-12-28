/** What keeps an answer from being sent, such as being too long. */
export function ConversationAskAlert({ text, wide }: { text: string; wide?: boolean }) {
  return (
    <p role="alert" className={`${wide ? "w-full " : ""}text-xs text-[var(--accent-red-text)]`}>
      {text}
    </p>
  );
}
