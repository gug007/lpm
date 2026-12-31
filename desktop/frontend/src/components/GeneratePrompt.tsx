// A request's prompt, or the field to change it in.
export function GeneratePrompt({
  prompt,
  editing,
  speech,
  oneLine = false,
  onChange,
}: {
  prompt: string;
  editing: boolean;
  speech: boolean;
  oneLine?: boolean;
  onChange: (prompt: string) => void;
}) {
  if (editing) {
    return (
      <textarea
        value={prompt}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        autoFocus
        aria-label={speech ? "Text to speak" : "Prompt"}
        className="w-full min-w-0 resize-y bg-transparent text-[13px] leading-relaxed text-[var(--text-primary)] outline-none"
      />
    );
  }
  return oneLine ? (
    <p title={prompt} className="truncate text-[13px] leading-[18px] text-[var(--text-primary)]">
      {prompt}
    </p>
  ) : (
    <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--text-primary)]">
      {prompt}
    </p>
  );
}
