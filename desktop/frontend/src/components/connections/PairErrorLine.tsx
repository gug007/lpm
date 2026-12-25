export function PairErrorLine({ text }: { text: string }) {
  return (
    <p role="alert" className="mt-2 px-1 text-[11px] text-[var(--accent-red-text)] [overflow-wrap:anywhere]">
      {text}
    </p>
  );
}
