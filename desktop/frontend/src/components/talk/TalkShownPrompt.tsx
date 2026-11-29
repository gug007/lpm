// The prompt a running plan sends, in full.
export function TalkShownPrompt({ text }: { text: string }) {
  return (
    <p className="min-w-0 whitespace-pre-wrap break-words py-1 text-[13px] font-medium leading-[18px] text-[var(--text-primary)]">
      {text}
    </p>
  );
}
