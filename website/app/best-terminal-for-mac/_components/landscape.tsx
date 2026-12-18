import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { AI_AGENTS_PATH } from "@/lib/links";

type Row = {
  name: string;
  whatItIs: string;
  whereItShines: string;
  howLpmDiffers: string;
};

const ROWS: Row[] = [
  {
    name: "Ghostty",
    whatItIs:
      "Fast, native, GPU-accelerated terminal emulator with a platform-native macOS UI.",
    whereItShines:
      "Raw rendering speed and native feel with almost no configuration required.",
    howLpmDiffers:
      "lpm doesn't compete on emulator speed — it manages the project around the terminal. If you only want a faster single pane, pick Ghostty.",
  },
  {
    name: "Warp",
    whatItIs:
      "AI-native terminal with block-based input. Open source since April 2026: the client is AGPLv3 and its UI crates MIT.",
    whereItShines:
      "AI assistance built into the shell itself: suggestions, command generation, agent features.",
    howLpmDiffers:
      "lpm takes the other route to AI: it runs the agent CLIs you already use — Claude Code, Codex — alongside your services instead of building AI into the shell.",
  },
  {
    name: "iTerm2",
    whatItIs:
      "The mature macOS standard, deeply configurable after 15+ years of development.",
    whereItShines:
      "Split panes, profiles, triggers, tmux integration — a setting for nearly everything.",
    howLpmDiffers:
      "iTerm2 manages sessions; lpm manages projects. One click starts the whole stack, with live output per service.",
  },
  {
    name: "WezTerm",
    whatItIs:
      "Cross-platform GPU-accelerated emulator configured entirely in Lua.",
    whereItShines:
      "One scriptable config that follows you across macOS, Linux, and Windows.",
    howLpmDiffers:
      "lpm is built Mac-first, and its per-project setup is edited in the app rather than scripted in Lua — it starts your services, not just your shell.",
  },
  {
    name: "Kitty",
    whatItIs:
      "OpenGL-rendered emulator for macOS, Linux and BSD, set up in a single kitty.conf file.",
    whereItShines:
      "Keyboard control: split layouts, tabs, and kittens — small programs that extend it, from remote file editing to Unicode input.",
    howLpmDiffers:
      "Kitty rewards you for scripting your setup; lpm keeps it in the app, where each project knows its own services and agents. If you live in config files, Kitty fits better.",
  },
  {
    name: "Alacritty",
    whatItIs:
      "Minimal GPU-accelerated emulator — deliberately no tabs or splits; most people pair it with tmux.",
    whereItShines:
      "Doing one thing fast. The simplest terminal on this list, by design.",
    howLpmDiffers:
      "The opposite philosophy: lpm puts services, project switching, and AI agents in one window. If minimalism is the point, Alacritty is the better pick.",
  },
  {
    name: "Terminal.app",
    whatItIs:
      "The terminal Apple ships with macOS, with tabs, window groups and profiles.",
    whereItShines:
      "Zero setup, and it is already there on every Mac you sit down at.",
    howLpmDiffers:
      "Terminal.app runs a shell; lpm runs the project around it, with every dev server in its own pane and Claude Code or Codex in the next tab.",
  },
];

export default function Landscape() {
  return (
    <section id="terminal-landscape" className="scroll-mt-20 py-20 sm:py-24">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="The 2026 field"
          title="Ghostty, Warp, iTerm2, WezTerm, Kitty, Alacritty, Terminal.app — and lpm"
          description="All seven are good terminals, and lpm is not trying to out-render them. Here is what each one is, where it wins, and where lpm sits."
          className="mb-12"
        />

        <div className="@container relative hidden md:block">
          <div className="overflow-x-auto rounded-2xl border border-gray-200 dark:border-gray-800">
            <table className="w-full min-w-[52rem] text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50/80 dark:border-gray-800 dark:bg-white/[0.025]">
                  <th
                    scope="col"
                    className="sticky left-0 z-20 bg-gray-50 px-5 py-4 text-left font-medium text-gray-500 dark:bg-[#171717] dark:text-gray-400"
                  >
                    Terminal
                  </th>
                  <th
                    scope="col"
                    className="w-[28%] px-4 py-4 text-left font-medium text-gray-500 dark:text-gray-400"
                  >
                    What it is
                  </th>
                  <th
                    scope="col"
                    className="w-[28%] px-4 py-4 text-left font-medium text-gray-500 dark:text-gray-400"
                  >
                    Where it shines
                  </th>
                  <th
                    scope="col"
                    className="w-[32%] px-4 py-4 text-left font-medium text-gray-500 dark:text-gray-400"
                  >
                    How lpm differs
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row, i) => (
                  <tr
                    key={row.name}
                    className={
                      i < ROWS.length - 1
                        ? "border-b border-gray-200 dark:border-gray-800"
                        : ""
                    }
                  >
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-white px-5 py-4 text-left align-top font-semibold text-gray-900 dark:bg-[#111] dark:text-white"
                    >
                      {row.name}
                    </th>
                    <td className="px-4 py-4 align-top leading-relaxed text-gray-600 dark:text-gray-400">
                      {row.whatItIs}
                    </td>
                    <td className="px-4 py-4 align-top leading-relaxed text-gray-600 dark:text-gray-400">
                      {row.whereItShines}
                    </td>
                    <td className="px-4 py-4 align-top leading-relaxed text-gray-700 dark:text-gray-300">
                      {row.howLpmDiffers}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-px right-px w-10 rounded-r-[15px] bg-gradient-to-l from-white to-transparent @min-[53rem]:hidden dark:from-[#111]"
          />
        </div>

        <ul className="space-y-4 md:hidden">
          {ROWS.map((row) => (
            <li
              key={row.name}
              className="rounded-2xl border border-gray-200 p-5 dark:border-gray-800"
            >
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                {row.name}
              </h3>
              <dl className="mt-3 space-y-3 text-sm leading-relaxed">
                <div>
                  <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    What it is
                  </dt>
                  <dd className="mt-0.5 text-gray-600 dark:text-gray-400">
                    {row.whatItIs}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Where it shines
                  </dt>
                  <dd className="mt-0.5 text-gray-600 dark:text-gray-400">
                    {row.whereItShines}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    How lpm differs
                  </dt>
                  <dd className="mt-0.5 text-gray-700 dark:text-gray-300">
                    {row.howLpmDiffers}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>

        <p className="mt-6 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          lpm is not a raw emulator replacement. It is for the day your
          terminal stops being one shell and becomes the place a whole project
          runs — dev servers with live logs, one-click switching between
          repos, and coding agents working next to your services. If agents
          are the reason you&apos;re shopping, see the guide to the{" "}
          <Link
            href={AI_AGENTS_PATH}
            className="underline underline-offset-2 hover:text-gray-900 dark:hover:text-white"
          >
            best terminal for Claude Code and Codex
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
