import Link from "next/link";
import { FeatureMatrix, type MatrixRow } from "@/components/vs/feature-matrix";
import { vsPath } from "@/lib/links";

const LINK =
  "font-medium underline underline-offset-2 hover:text-gray-900 dark:hover:text-white";

const ROWS: MatrixRow[] = [
  {
    label: "On Windows",
    lpm: "Windows 11 x64, in beta",
    competitor: "planned, with no version to download yet",
  },
  {
    label: "On Linux",
    lpm: "our own .deb, .rpm and AppImage for x86-64, in beta",
    competitor: "packages from the distributions, Ubuntu 26.04's own among them, and the community",
  },
  {
    label: "Drawing text",
    lpm: "good enough for logs and agents; not a contest it tries to win",
    competitor: "its own engine on Metal or OpenGL, with ligatures and inline images",
  },
  {
    label: "Changing how it looks",
    lpm: "takes the font, size and colors from your Ghostty config",
    competitor: "hundreds of built-in themes, or colors you write yourself",
  },
  {
    label: "Tabs, and panes split within them",
    lpm: true,
    competitor: true,
  },
  {
    label: "A terminal that slides in over any app",
    lpm: false,
    competitor: "Quick Terminal, on macOS",
  },
  {
    label: "Searching what scrolled past",
    lpm: "in any tab, with a filter that hides every other line",
    competitor: "yes, since version 1.4",
  },
  {
    label: "What comes back after you quit",
    lpm: "tabs, splits and the Claude Code or Codex conversation; servers never stopped",
    competitor: "windows, tabs and splits on macOS; on Linux you start fresh",
  },
  {
    label: "Bringing up a project's servers",
    lpm: "found in the repo, started together",
    competitor: "you type each command, or script it with AppleScript on a Mac",
  },
  {
    label: "The port a server ended up on",
    lpm: "written on its tab",
    competitor: "wherever the server prints it",
  },
  {
    label: "Noticing that an agent needs an answer",
    lpm: "a mark on the tab and in the sidebar, a sound, and a push to your phone",
    competitor: "a desktop notification, when the program sends one",
  },
  {
    label: "Giving two agents the same repo",
    lpm: "a worktree or a full copy for each, from one dialog",
    competitor: "you make the folders with Git",
  },
  {
    label: "Where settings live",
    lpm: "a settings window, with a form for each project",
    competitor: "one text file, and good defaults if you never open it",
  },
  {
    label: "Who's behind it, and the price",
    lpm: "an open-source project under MIT, free",
    competitor: "a non-profit, under MIT, free",
  },
];

export default function Matrix() {
  return (
    <FeatureMatrix
      id="matrix"
      title="Ghostty and lpm, line by line"
      description="Fourteen rows. Ghostty is the better terminal: text, themes and Quick Terminal all go its way."
      competitorName="Ghostty"
      rows={ROWS}
      footnote={
        <>
          Coming from another terminal? There are pages for{" "}
          <Link href={vsPath("iterm2")} className={LINK}>
            iTerm2
          </Link>{" "}
          and{" "}
          <Link href={vsPath("warp")} className={LINK}>
            Warp
          </Link>{" "}
          too.
        </>
      }
    />
  );
}
