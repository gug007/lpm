import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { BEST_TERMINAL_MAC_PATH } from "@/lib/links";
import { checkedLabel } from "@/lib/rival-facts";
import { ITERM2_CHECKED } from "./checked";

type Alternative = {
  name: string;
  href: string;
  runsOn: string;
  licence: string;
  body: string;
};

const ALTERNATIVES: Alternative[] = [
  {
    name: "Ghostty",
    href: "https://ghostty.org/docs/about",
    runsOn: "macOS, Linux",
    licence: "MIT",
    body: "Fast, feature-rich and native, in its own words: a Swift and AppKit app on the Mac, a GTK app on Linux, with tabs and splits on both.",
  },
  {
    name: "Warp",
    href: "https://github.com/warpdotdev/Warp",
    runsOn: "macOS, Windows, Linux",
    licence: "AGPL v3, UI crates MIT",
    body: "An agentic development environment born out of the terminal: use its own coding agent, or bring Claude Code, Codex or Gemini CLI.",
  },
  {
    name: "WezTerm",
    href: "https://wezterm.org/",
    runsOn: "macOS, Windows, Linux, FreeBSD, NetBSD",
    licence: "MIT",
    body: "A GPU-accelerated emulator and multiplexer in one, configured in Lua; a little more configuration turns on multiplexing much like tmux's.",
  },
  {
    name: "Kitty",
    href: "https://sw.kovidgoyal.net/kitty/",
    runsOn: "macOS, Linux, the BSDs",
    licence: "GPL v3",
    body: "Fast, feature-rich and GPU based, with tabs, splits and layouts, startup sessions that set up your working environment, and kittens you write in Python.",
  },
  {
    name: "Alacritty",
    href: "https://github.com/alacritty/alacritty",
    runsOn: "macOS, Linux, BSD, Windows",
    licence: "Apache 2.0",
    body: "A fast OpenGL emulator with sensible defaults that leaves out tabs and splits on purpose — those it leaves to a window manager or a multiplexer such as tmux.",
  },
  {
    name: "Terminal.app",
    href: "https://support.apple.com/guide/terminal/welcome/mac",
    runsOn: "macOS",
    licence: "comes with macOS",
    body: "Already on your Mac: windows, tabs, profiles and window groups, with nothing to install. iTerm2 describes itself as its replacement.",
  },
];

const META_CLASS = "mt-1 text-xs text-gray-500 dark:text-gray-400";

export function EmulatorShelf() {
  return (
    <section id="alternatives" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-4xl mx-auto px-6">
        <SectionHeader
          eyebrow="The alternatives"
          title="iTerm2 alternatives for Mac, one line each"
          description="Six emulators you can switch to, in no particular order, each described from its own project's pages. Then lpm, which is not an emulator and runs beside whichever one you keep."
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {ALTERNATIVES.map((item) => (
            <article
              key={item.name}
              className="rounded-2xl border border-gray-200 p-6 transition-colors duration-200 hover:border-gray-300 dark:border-gray-800 dark:hover:border-gray-700"
            >
              <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline-offset-2 hover:underline"
                >
                  {item.name}
                </a>
              </h3>
              <p className={META_CLASS}>
                {item.runsOn} · {item.licence}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {item.body}
              </p>
            </article>
          ))}

          <article className="rounded-2xl border border-gray-300 bg-gray-50/70 p-6 sm:col-span-2 dark:border-gray-700 dark:bg-white/[0.03]">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">
              lpm
            </h3>
            <p className={META_CLASS}>
              macOS, with Windows and Linux in beta · MIT
            </p>
            <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              Not an emulator, so not a swap for any of the six. It runs the
              project: one click starts every service, each service tab shows
              the port it listens on, and Claude Code and Codex get tabs beside
              them. Open in hands the folder to Terminal.app, iTerm2, Ghostty or
              Warp, and Settings → Terminal can borrow the font and colors you
              set in iTerm2, Ghostty, Kitty or Alacritty.
            </p>
          </article>
        </div>

        <p className="mt-4 text-center text-xs text-gray-500 dark:text-gray-400">
          Checked{" "}
          <time dateTime={ITERM2_CHECKED}>{checkedLabel(ITERM2_CHECKED)}</time>{" "}
          against each project&apos;s own site or README — follow a name to its
          source.
        </p>

        <div className="mt-6 rounded-2xl border border-gray-200 bg-gray-50/50 p-6 dark:border-gray-800 dark:bg-white/[0.02]">
          <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
            What none of them does is read your repo, list the services it
            finds, and put the port each one listens on onto its tab. That is
            the part lpm takes, whichever of these you keep open.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
            lpm does ship a terminal of its own, because the panes have to live
            somewhere.{" "}
            <Link
              href={BEST_TERMINAL_MAC_PATH}
              className="font-medium underline underline-offset-2 hover:text-gray-900 dark:hover:text-white"
            >
              What it includes is listed here
            </Link>{" "}
            — it is a shell in a tab, not an entry on the list above.
          </p>
        </div>
      </div>
    </section>
  );
}
