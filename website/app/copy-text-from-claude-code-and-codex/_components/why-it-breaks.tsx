import { SectionHeader } from "@/components/section-header";

const CAUSES = [
  {
    problem: "Line breaks in the middle of sentences",
    terminal: ["⏺ The deploy failed because the database is two", "  migrations behind production. Run this from the"],
    why: "Claude Code and Codex wrap their replies to fit the window themselves, so each wrapped line ends in a real line break, and the terminal copies it.",
    fix: "The chat is drawn from the session's transcript, the text the agent wrote before anything was wrapped. Paragraphs paste whole.",
  },
  {
    problem: "An indent and a ⏺ on every copy",
    terminal: ["⏺ Done. Run:", "  npm run migrate"],
    why: "The marker and the indent under it are characters on the screen like any other, so a selection takes them along.",
    fix: "Copy takes the words only. Nothing to strip before you paste into a doc, a commit message or Slack.",
  },
  {
    problem: "Commands that fail when pasted",
    terminal: ["  npx prisma migrate deploy && npm run build && npm", "  run start -- --port 3000"],
    why: "A long command wraps onto two lines. Pasted into a shell, each line runs on its own: here, a bare npm, then “run start”, which isn't a command.",
    fix: "Copy on the code block takes the command as one line. Run in terminal types it at a prompt for you to run.",
  },
  {
    problem: "Links cut in two",
    terminal: ["  https://ci.example.com/saas-app/runs/9182736455/jo", "  bs/build/logs"],
    why: "A URL longer than the window is split across rows, and the pasted half opens a page that isn't there.",
    fix: "A link stays one link, whatever the width of the window.",
  },
  {
    problem: "Dragging scrolls instead of selecting, or Ctrl+C stops the agent",
    terminal: ["^C", "Press Ctrl-C again to exit"],
    why: "When the CLI takes the mouse, a drag goes to it rather than to your terminal. On Linux and Windows, Ctrl+C means stop, and the terminal's copy key is Ctrl+Shift+C.",
    fix: "Selecting text works the way it does on a web page, and copying never touches the agent.",
  },
];

export default function WhyItBreaks() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="Copy paste not working?"
          title="Why copying from the Claude Code and Codex terminal goes wrong"
          description="Five reasons a copy from the terminal pastes badly, and what's different in lpm's chat view."
        />
        <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {CAUSES.map(({ problem, terminal, why, fix }) => (
            <li key={problem} className="grid gap-4 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-8">
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{problem}</h3>
                <pre
                  aria-label="Copied from the terminal"
                  className="mt-3 overflow-x-auto rounded-lg bg-[#161616] px-3.5 py-2.5 font-mono text-[11.5px] leading-[1.6] text-[#999999]"
                >
                  {terminal.join("\n")}
                </pre>
                <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{why}</p>
              </div>
              <div className="min-w-0 md:pt-0.5">
                <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                  In lpm&apos;s chat view
                </p>
                <p className="mt-2 text-sm leading-relaxed text-gray-700 dark:text-gray-300">{fix}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
