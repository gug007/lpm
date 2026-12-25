// What the user wrote back to a run.
export function JobMessageBubble({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`flex justify-end ${className}`}>
      <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-[var(--bg-secondary)] px-4 py-2.5 text-[13px] leading-relaxed text-[var(--text-primary)] [overflow-wrap:anywhere]">
        {text}
      </div>
    </div>
  );
}
