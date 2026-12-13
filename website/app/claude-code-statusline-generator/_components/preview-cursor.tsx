export function PreviewCursor() {
  return (
    <span
      aria-hidden
      className="mr-px inline-block h-[1.15em] w-[0.6em] translate-y-[0.2em] bg-zinc-300 motion-safe:animate-[caret-blink_1.1s_steps(1,end)_infinite]"
    />
  );
}
