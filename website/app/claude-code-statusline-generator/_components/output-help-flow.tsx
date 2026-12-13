import { ArrowRight, Braces, FileCode, PanelBottom } from "lucide-react";
import { CODEX_DOT, INLINE_CODE } from "@/app/claude-code-codex-token-usage/_components/page-styles";

const STEPS = [
  {
    icon: Braces,
    title: "Claude Code sends the session",
    body: (
      <>
        After each new message, at most every 300 ms, Claude Code runs your command and pipes it
        the session as JSON: model, folder, context, cost, limits.
      </>
    ),
  },
  {
    icon: FileCode,
    title: "Your script prints one line",
    body: (
      <>
        <code className={INLINE_CODE}>statusline.sh</code> reads the fields it needs with jq,
        leaves out anything empty, and prints the line with ANSI colors.
      </>
    ),
  },
  {
    icon: PanelBottom,
    title: "The line shows at the bottom",
    body: (
      <>
        Claude Code draws whatever the script prints at the bottom of the session, and redraws it
        on the next update.
      </>
    ),
  },
];

export function OutputHelpFlow() {
  return (
    <div className="space-y-4">
      <ol className="grid gap-3 md:grid-cols-3 md:gap-0">
        {STEPS.map((step, index) => (
          <li key={step.title} className="relative flex md:items-stretch">
            <div className="flex-1 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.02]">
              <div className="mb-3 flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-gray-700 dark:bg-white/[0.06] dark:text-gray-200">
                  <step.icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="font-mono text-xs text-gray-400 dark:text-gray-500">0{index + 1}</span>
              </div>
              <h3 className="mb-1.5 text-[15px] font-semibold text-gray-900 dark:text-gray-100">
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">{step.body}</p>
            </div>
            {index < STEPS.length - 1 && (
              <span
                aria-hidden
                className="hidden w-6 shrink-0 items-center justify-center text-gray-300 md:flex dark:text-gray-600"
              >
                <ArrowRight className="h-4 w-4" />
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-gray-50 px-5 py-4 text-sm leading-relaxed text-gray-600 dark:bg-white/[0.03] dark:text-gray-400">
        <span className="flex items-center gap-2 font-semibold text-gray-900 dark:text-gray-100">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CODEX_DOT }} aria-hidden />
          Codex needs no script
        </span>
        <span className="min-w-0 flex-1 basis-72">
          It draws the footer itself from the item IDs in{" "}
          <code className={INLINE_CODE}>[tui] status_line</code>, joined by &quot; · &quot;, and
          leaves out items it can&apos;t fill.
        </span>
      </div>
    </div>
  );
}
