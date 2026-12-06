import type { Line } from "@/components/terminal-line";

// A wrapped line hangs under the text after its marker ("⏺ ", "  ⎿  ",
// "     13 "), the way the CLIs re-wrap to the terminal's width.
const MARKER = /^\s*(?:[⏺•›❯⎿└-]|\d+)?\s*/u;

export function TerminalPane({ lines, label }: { lines: Line[]; label: string }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="flex min-h-0 flex-1 flex-col-reverse overflow-x-hidden overflow-y-auto overscroll-contain bg-[#161616] px-3.5 py-3 font-mono text-[11px] leading-[1.5] text-[#d4d4d4] focus-visible:outline-none sm:text-[12px]"
    >
      <div className="min-w-0">
        {lines.map((l, i) => {
          const text = l.spans.map((span) => span.t).join("");
          const rule = text.startsWith("─");
          const hang = rule ? 0 : (MARKER.exec(text)?.[0].length ?? 0);
          return (
            <div key={i} className={`${l.gap && i > 0 ? "mt-[1.5em]" : ""} ${l.band ?? ""}`}>
              <div
                className={rule ? "overflow-hidden whitespace-pre" : "whitespace-pre-wrap [overflow-wrap:anywhere]"}
                style={hang ? { paddingLeft: `${hang}ch`, textIndent: `-${hang}ch` } : undefined}
              >
                {l.spans.map((span, j) => (
                  <span key={j} className={span.c}>
                    {span.t}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
