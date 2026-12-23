import { SectionHeader } from "@/components/section-header";
import { checkedLabel, WARP_FACTS } from "@/lib/rival-facts";

type Pick = {
  want: string;
  name: string;
  href?: string;
  runsOn: string;
  body: string;
};

const PICKS: Pick[] = [
  {
    want: "A fast terminal with no AI in it",
    name: "Ghostty",
    href: "https://ghostty.org/docs/features",
    runsOn: "macOS and Linux · MIT",
    body: "Tabs, splits and hundreds of themes, with settings in one text file. There's no Windows version yet.",
  },
  {
    want: "The same terminal on Windows, Mac and Linux",
    name: "WezTerm",
    href: "https://wezterm.org/",
    runsOn: "macOS, Windows, Linux · MIT",
    body: "You set it up in Lua, and it can keep panes and sessions running much like tmux.",
  },
  {
    want: "What Windows already offers",
    name: "Windows Terminal",
    href: "https://github.com/microsoft/terminal",
    runsOn: "Windows · MIT",
    body: "Microsoft's own, with tabs, panes and a profile for PowerShell, Command Prompt and each WSL distribution.",
  },
  {
    want: "The most settings on a Mac",
    name: "iTerm2",
    href: "https://iterm2.com/documentation.html",
    runsOn: "macOS · GPLv2",
    body: "Triggers, smart selection, a Python API, and an integration for Claude Code.",
  },
  {
    want: "Your projects and agents started for you",
    name: "lpm",
    runsOn: "macOS; Windows and Linux in beta · MIT",
    body: "Add a folder and lpm finds its dev servers. Claude Code and Codex get tabs beside them, and a second agent gets its own copy of the project.",
  },
];

export default function TerminalPicks() {
  return (
    <section id="alternatives" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeader
          eyebrow="Warp alternatives"
          title="Pick by what you want instead"
          description="Five free, open-source apps. Four are terminals, and the last one runs whole projects."
          className="mb-10"
        />
        <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {PICKS.map((pick) => (
            <li
              key={pick.name}
              className="grid gap-x-8 gap-y-2 p-5 sm:p-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
            >
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {pick.want}
                </p>
                <h3 className="mt-1 text-lg font-semibold text-gray-900 dark:text-gray-100">
                  {pick.href ? (
                    <a
                      href={pick.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline-offset-4 hover:underline"
                    >
                      {pick.name}
                    </a>
                  ) : (
                    pick.name
                  )}
                </h3>
              </div>
              <div>
                <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                  {pick.body}
                </p>
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  {pick.runsOn}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-center text-xs text-gray-500 dark:text-gray-400">
          Checked{" "}
          <time dateTime={WARP_FACTS.checked}>
            {checkedLabel(WARP_FACTS.checked)}
          </time>
          . Each name leads to that project&apos;s own page.
        </p>
      </div>
    </section>
  );
}
