import { loadedText } from "./demo-load-text";
import type { DemoLoad } from "./use-demo-frame";

// Runs under the header. Once the code is in, the app still has to start, so
// the line keeps moving rather than sitting full.
export function DemoLoadLine({ load }: { load: DemoLoad }) {
  if (load.starting) {
    return (
      <div
        role="progressbar"
        aria-label="Starting the demo"
        aria-valuetext="Starting"
        className="h-0.5 shrink-0 overflow-hidden bg-[#5a5a5a]"
      >
        <div className="h-full w-1/4 bg-[#e5e5e5] motion-safe:animate-[demo-load-sweep_1.1s_ease-in-out_infinite] motion-reduce:hidden" />
      </div>
    );
  }
  const percent = Math.round(load.fraction * 100);
  return (
    <div
      role="progressbar"
      aria-label="Loading the demo"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={loadedText(load)}
      className="h-0.5 shrink-0 bg-[#262626]"
    >
      <div
        className="h-full bg-[#e5e5e5] motion-safe:transition-[width] motion-safe:duration-200"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
