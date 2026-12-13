const BAR = "h-1.5 w-2.5 rounded-full bg-current opacity-35";

export function LayoutSeparatorSample({ char }: { char: string }) {
  return (
    <span aria-hidden className="inline-flex items-center gap-1 font-mono text-[15px] leading-none">
      <span className={BAR} />
      {char ? <span className="w-2 text-center">{char}</span> : <span className="w-2" />}
      <span className={BAR} />
    </span>
  );
}
