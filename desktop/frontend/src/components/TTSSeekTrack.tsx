import { useSeekTrack } from "../hooks/useSeekTrack";

// How far the reading has got, and where a click or an arrow key takes it.
export function TTSSeekTrack({
  className,
  fillClassName,
  knobClassName,
}: {
  className: string;
  fillClassName: string;
  knobClassName: string;
}) {
  const { pct, slider } = useSeekTrack();
  return (
    <div {...slider} className={`group relative cursor-pointer outline-none ${className}`}>
      <div
        className={`absolute inset-y-0 left-0 transition-[width] duration-150 ${fillClassName}`}
        style={{ width: `${pct}%` }}
      />
      <div
        className={`absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ${knobClassName}`}
        style={{ left: `calc(${pct}% - 5px)` }}
      />
    </div>
  );
}
