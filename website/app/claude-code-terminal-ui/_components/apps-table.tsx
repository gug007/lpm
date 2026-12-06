import { SectionHeader } from "@/components/section-header";
import { ShortcutLabel } from "@/components/shortcut-label";
import type { ReactNode } from "react";

const COLUMNS = ["Terminal alone", "Desktop apps", "lpm"] as const;

const MUTED = "text-gray-500 dark:text-gray-400";
const LPM = "bg-gray-100/70 text-gray-900 dark:bg-white/[0.04] dark:text-white";

const ROWS: { label: string; cells: [ReactNode, ReactNode, ReactNode] }[] = [
  {
    label: "Each step on one line, diffs a click away, a recap per turn",
    cells: ["Inline in the scrollback", "Yes", "Yes"],
  },
  {
    label: "Keeps the claude or codex CLI you already run",
    cells: ["Yes", "A separate app instead", "Yes, in a tab"],
  },
  {
    label: "Flip one session between terminal and chat",
    cells: ["Terminal only", "App view only", <>Yes, <ShortcutLabel key="chord" mac="⌘⇧Y" /></>],
  },
  {
    label: "Claude Code and Codex in one window",
    cells: ["As two tabs", "One app each", "Yes"],
  },
  {
    label: "Your shell, dev servers and git beside the agent",
    cells: ["In other tabs and windows", "Partly", "Yes, in the same project"],
  },
];

export default function AppsTable() {
  return (
    <section id="apps" className="scroll-mt-20 border-y border-gray-100 bg-gray-50/70 py-20 sm:py-24 dark:border-gray-800/70 dark:bg-white/[0.015]">
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeader
          eyebrow="Compared"
          title="Claude Code terminal vs desktop app vs lpm"
          description="The Claude and Codex desktop apps give you a nicer UI by moving you out of the terminal. lpm gives that view to the terminal session you already have."
        />
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-[#111]">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/60 dark:border-gray-800 dark:bg-white/[0.02]">
                <th scope="col" className="w-2/5 px-5 py-4 text-left font-medium text-gray-500 dark:text-gray-400">
                  <span className="sr-only">What you get</span>
                </th>
                {COLUMNS.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className={`px-3 py-4 text-center font-semibold ${column === "lpm" ? LPM : MUTED}`}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(({ label, cells }, i) => (
                <tr key={label} className={i < ROWS.length - 1 ? "border-b border-gray-200 dark:border-gray-800" : ""}>
                  <th scope="row" className="px-5 py-4 text-left font-normal text-gray-700 dark:text-gray-300">
                    {label}
                  </th>
                  {cells.map((cell, j) => (
                    <td
                      key={j}
                      className={`px-3 py-4 text-center ${COLUMNS[j] === "lpm" ? `${LPM} font-medium` : MUTED}`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-center text-xs text-gray-500 dark:text-gray-400">
          Desktop apps: Anthropic&apos;s Claude app (its Code tab) and OpenAI&apos;s Codex app.
        </p>
      </div>
    </section>
  );
}
