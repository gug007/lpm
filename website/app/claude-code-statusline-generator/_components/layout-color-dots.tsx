const DOTS = ["bg-[#F09978]", "bg-cyan-400", "bg-green-500", "bg-blue-500"];

export function LayoutColorDots({ on }: { on: boolean }) {
  return (
    <span aria-hidden className="hidden shrink-0 items-center gap-1 sm:flex">
      {DOTS.map((color) => (
        <span
          key={color}
          className={`h-2.5 w-2.5 rounded-full motion-safe:transition-colors motion-safe:duration-200 ${
            on ? color : "bg-gray-200 dark:bg-gray-700"
          }`}
        />
      ))}
    </span>
  );
}
