import { memo } from "react";
import { AnsiLine } from "./AnsiLine";

interface RunOutputLinesProps {
  lines: string[];
  // How many came before the first of these, so a line keeps its place in the
  // list as older ones are dropped.
  from?: number;
}

/** A run's output with its colors. Kept across the clock's ticks and hovers of
 *  the card around it, which would otherwise redraw every line each second. */
export const RunOutputLines = memo(function RunOutputLines({ lines, from = 0 }: RunOutputLinesProps) {
  return lines.map((line, i) => (
    <div key={from + i} className="whitespace-pre-wrap break-all">
      {line ? <AnsiLine text={line} /> : "\u00A0"}
    </div>
  ));
});
