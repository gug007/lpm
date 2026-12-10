import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { vsPath } from "@/lib/links";
import { CMUX_FACTS, checkedLabel } from "@/lib/rival-facts";
import { TMUX_CHECKED } from "./checked";

type Alternative = {
  name: string;
  href: string;
  external: boolean;
  takes: string;
  runsOn: string;
  licence: string;
  body: string;
};

const ALTERNATIVES: Alternative[] = [
  {
    name: "Zellij",
    href: "https://zellij.dev/documentation/",
    external: true,
    takes: "Another multiplexer",
    runsOn: "macOS, Linux, Windows",
    licence: "MIT",
    body: "A terminal workspace that aims to be good out of the box: floating panes, layouts in KDL files that can start a command in each pane, and sessions that come back after a quit or a crash, each command waiting for you to press Enter.",
  },
  {
    name: "WezTerm",
    href: "https://wezterm.org/multiplexing.html",
    external: true,
    takes: "Terminal and multiplexer",
    runsOn: "macOS, Windows, Linux, FreeBSD, NetBSD",
    licence: "MIT",
    body: "A GPU-accelerated terminal that is also a multiplexer. Its tabs and windows last until you close them; a few lines of Lua turn on multiplexing much like tmux's, locally or over SSH with WezTerm on the other end.",
  },
  {
    name: "Splits in iTerm2, Ghostty or Kitty",
    href: vsPath("iterm2"),
    external: false,
    takes: "Panes only",
    runsOn: "macOS; Ghostty and Kitty on Linux too",
    licence: "all three open source",
    body: "All three split a window into panes already. Kitty adds layouts, and startup sessions that lay out your working environment; iTerm2 can draw tmux's own sessions as native tabs. If panes were all you wanted from tmux, you may need nothing new.",
  },
  {
    name: "tmuxinator or tmuxp",
    href: "https://github.com/tmuxinator/tmuxinator",
    external: true,
    takes: "Keeps tmux",
    runsOn: "needs tmux installed",
    licence: "MIT",
    body: "Not replacements: they script tmux. Describe the windows, panes and commands in one YAML file and one command builds the session — tmuxinator in Ruby, tmuxp in Python, which can also freeze a running session into a file.",
  },
  {
    name: "cmux",
    href: vsPath("cmux"),
    external: false,
    takes: "Panes for agents",
    runsOn: "macOS",
    licence: CMUX_FACTS.license,
    body: "A Ghostty-based Mac terminal with vertical tabs, splits and notifications for AI coding agents. It has its own comparison with lpm.",
  },
];

const CHIP_CLASS =
  "inline-block rounded-full border border-gray-200 dark:border-gray-800 bg-white/70 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium uppercase tracking-widest text-gray-600 dark:text-gray-400";
const META_CLASS = "mt-1 text-xs text-gray-500 dark:text-gray-400";
const BODY_CLASS =
  "mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400";
const NAME_LINK_CLASS = "underline-offset-2 hover:underline";

export default function Alternatives() {
  return (
    <section id="alternatives" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="The alternatives"
          title="tmux alternatives on a Mac, and the job each one takes"
          description="Five options and lpm, unranked, each summed up from its own docs — with the part of tmux it actually replaces."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ALTERNATIVES.map((item) => (
            <article
              key={item.name}
              className="rounded-2xl border border-gray-200 p-6 dark:border-gray-800"
            >
              <span className={CHIP_CLASS}>{item.takes}</span>
              <h3 className="mt-3 font-semibold text-gray-900 dark:text-gray-100">
                {item.external ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={NAME_LINK_CLASS}
                  >
                    {item.name}
                  </a>
                ) : (
                  <Link href={item.href} className={NAME_LINK_CLASS}>
                    {item.name}
                  </Link>
                )}
              </h3>
              <p className={META_CLASS}>
                {item.runsOn} · {item.licence}
              </p>
              <p className={BODY_CLASS}>{item.body}</p>
            </article>
          ))}

          <article className="rounded-2xl border border-gray-300 bg-gray-50/70 p-6 dark:border-gray-700 dark:bg-white/[0.03]">
            <span className={CHIP_CLASS}>The dev stack</span>
            <h3 className="mt-3 font-semibold text-gray-900 dark:text-gray-100">
              lpm
            </h3>
            <p className={META_CLASS}>
              macOS · Windows and Linux in beta · MIT
            </p>
            <p className={BODY_CLASS}>
              Not a multiplexer: it takes the dev-stack job. Every service in
              the repo gets its own live pane, started with one click and still
              running after you quit the app — no <code>.tmux.conf</code>, and
              no tmux installed.
            </p>
          </article>
        </div>

        <p className="mt-4 text-center text-xs text-gray-500 dark:text-gray-400">
          Checked{" "}
          <time dateTime={TMUX_CHECKED}>{checkedLabel(TMUX_CHECKED)}</time>{" "}
          against each project&apos;s own docs or README; the sources are
          listed at the top of the page.
        </p>
      </div>
    </section>
  );
}
