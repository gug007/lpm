import { Check, ClipboardPaste, Minus, X } from "lucide-react";
import { inspectClipboard, type Verdict } from "./clipboard-check";

export type Clip = { source: string; text: string; reached: boolean; sample?: boolean };

const VERDICT = {
  ok: { Icon: Check, tone: "text-emerald-600 dark:text-emerald-400" },
  broken: { Icon: X, tone: "text-rose-600 dark:text-rose-400" },
  absent: { Icon: Minus, tone: "text-gray-400 dark:text-gray-500" },
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// What the last copy put on the clipboard, with its line breaks and indents
// made visible, and the four things that decide whether it pastes cleanly.
export function ClipboardPreview({ clip, marker }: { clip: Clip; marker: string }) {
  const report = inspectClipboard(clip.text);
  const last = report.lines.length - 1;
  const checks: { verdict: Verdict; text: string }[] = [
    {
      verdict: report.midBreaks.size ? "broken" : "ok",
      text: report.midBreaks.size
        ? `${plural(report.midBreaks.size, "line break")} in the middle of a line`
        : "No line breaks in the middle of a line",
    },
    {
      verdict: report.indented || report.marker ? "broken" : "ok",
      text:
        report.indented || report.marker
          ? [report.indented && `${plural(report.indented, "indented line")}`, report.marker && `a ${marker} at the start`]
              .filter(Boolean)
              .join(" and ")
          : `No indents, no ${marker}`,
    },
    {
      verdict: report.command,
      text:
        report.command === "ok"
          ? "The command runs as one line"
          : report.command === "broken"
            ? `The command is cut in two: a shell also runs “${report.strayCommand}” on its own`
            : "No command in this copy",
    },
    {
      verdict: report.link,
      text:
        report.link === "ok"
          ? "The link opens"
          : report.link === "broken"
            ? "The link is cut in two and won't open"
            : "No link in this copy",
    },
  ];

  return (
    <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 dark:border-gray-800 dark:bg-[#121212]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-gray-950 dark:text-white">
          <ClipboardPaste className="h-4 w-4" aria-hidden />
          What you&apos;d paste
        </h3>
        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-white/[0.06] dark:text-gray-300">
          {clip.source}
          {clip.sample && " (example)"}
        </span>
        {!clip.reached && !clip.sample && (
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Your browser kept it off the clipboard, but this is what it would hold.
          </span>
        )}
      </div>
      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div
          aria-live="polite"
          className="min-w-0 rounded-lg bg-gray-50 px-3.5 py-3 font-mono text-[12px] leading-[1.6] text-gray-800 dark:bg-white/[0.03] dark:text-gray-200"
        >
          {report.lines.map((line, i) => {
            const lead = /^ */.exec(line)?.[0].length ?? 0;
            const rest = line.slice(lead);
            const marked = /^[⏺•]\s/u.test(rest);
            return (
              <div key={i} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {lead > 0 && <span className="text-amber-600 dark:text-amber-400">{"·".repeat(lead)}</span>}
                {marked ? (
                  <>
                    <span className="rounded-sm bg-amber-400/20 text-amber-700 dark:text-amber-300">{rest[0]}</span>
                    {rest.slice(1)}
                  </>
                ) : (
                  rest
                )}
                {i < last && (
                  <span
                    aria-label={report.midBreaks.has(i) ? "line break in the middle of a line" : "line break"}
                    className={
                      report.midBreaks.has(i)
                        ? "ml-0.5 rounded-sm bg-rose-500/15 px-0.5 text-rose-600 dark:text-rose-400"
                        : "ml-0.5 text-gray-400 dark:text-gray-600"
                    }
                  >
                    ↵
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <ul className="space-y-3 text-sm">
          {checks.map(({ verdict, text }) => {
            const { Icon, tone } = VERDICT[verdict];
            return (
              <li key={text} className="flex gap-2.5 leading-snug text-gray-700 dark:text-gray-300">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-label={verdict === "ok" ? "Good" : verdict === "broken" ? "Broken" : "Not copied"} />
                <span>{text}</span>
              </li>
            );
          })}
          <li className="border-t border-gray-100 pt-3 text-xs leading-relaxed text-gray-500 dark:border-gray-800 dark:text-gray-400">
            <span className="text-rose-600 dark:text-rose-400">↵</span> marks a line break the terminal added,{" "}
            <span className="text-amber-600 dark:text-amber-400">·</span> a space of indent. Copy from either window, or
            select some words and press ⌘C or Ctrl+C.
          </li>
        </ul>
      </div>
    </div>
  );
}
