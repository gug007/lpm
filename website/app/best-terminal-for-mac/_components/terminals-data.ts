import {
  GHOSTTY_FACTS,
  WARP_FACTS,
  WEZTERM_FACTS,
} from "@/lib/rival-facts";
import { vsPath } from "@/lib/links";

export type MacTerminal = {
  name: string;
  bestFor: string;
  why: string;
  notFor: string;
  tabsAndSplits: string;
  devServers: string;
  agents: string;
  alsoOn: string;
  price: string;
  // Its own site; lpm needs no link to itself.
  site?: { href: string; label: string };
  compareHref?: string;
};

export const COLUMNS: { key: Exclude<keyof MacTerminal, "site">; label: string }[] = [
  { key: "bestFor", label: "Best for" },
  { key: "tabsAndSplits", label: "Tabs and splits" },
  { key: "devServers", label: "Your dev servers" },
  { key: "agents", label: "Claude Code and Codex" },
  { key: "alsoOn", label: "Also runs on" },
  { key: "price", label: "Price" },
];

export const TERMINALS: MacTerminal[] = [
  {
    name: "lpm",
    bestFor: "Running whole projects and coding agents",
    why: "Every repo sits in a sidebar. Start brings up its dev servers, each in a tab with its port, and Claude Code and Codex run in the tabs next to them.",
    notFor:
      "you want one fast window and nothing around it. Get Ghostty.",
    tabsAndSplits: "Both",
    devServers: "Finds them and starts them together",
    agents: "Status for Claude Code, Codex and others, plus alerts",
    alsoOn: "Windows, Linux (beta)",
    price: "Free, open source (MIT)",
  },
  {
    name: "Ghostty",
    bestFor: "Speed with a native Mac feel",
    why: "Its Mac interface is written in Swift, text is drawn on the graphics chip, and it works well before you touch a setting.",
    notFor:
      "you'd rather not edit a text file to change a setting.",
    tabsAndSplits: "Both",
    devServers: "You type the commands",
    agents: "Alerts from both; no waiting or done status",
    alsoOn: "Linux",
    price: `Free, open source (${GHOSTTY_FACTS.license})`,
    compareHref: vsPath("ghostty"),
    site: { href: "https://ghostty.org/download", label: "Get Ghostty" },
  },
  {
    name: "iTerm2",
    bestFor: "A setting for everything",
    why: "Profiles, triggers, split panes and tmux integration, built up over more than 15 years.",
    notFor:
      "you want something simple, or the same app on Windows or Linux.",
    tabsAndSplits: "Both",
    devServers: "You set commands in profiles and save a window layout",
    agents: "Status for both; alerts after a setting",
    alsoOn: "Mac only",
    price: "Free, open source (GPL)",
    compareHref: vsPath("iterm2"),
    site: { href: "https://iterm2.com/", label: "Get iTerm2" },
  },
  {
    name: "Warp",
    bestFor: "AI built into the prompt",
    why: "You edit commands like text, output comes in blocks, and its own agent can write and run commands for you.",
    notFor:
      "you want a plain terminal, without output in blocks or an AI agent built in.",
    tabsAndSplits: "Both",
    devServers: "You describe a tab with its commands",
    agents: "Its own agent; status and alerts for both after a plugin",
    alsoOn: "Windows, Linux",
    price: `Free, open source; AI plans from ${WARP_FACTS.cheapestPlan}`,
    compareHref: vsPath("warp"),
    site: { href: "https://www.warp.dev/", label: "Get Warp" },
  },
  {
    name: "WezTerm",
    bestFor: "One setup on Mac, Windows and Linux",
    why: "A single Lua file sets it up everywhere, and it can split panes and connect to other computers without tmux.",
    notFor: `you don't want to write Lua, or you want a recent stable release. The newest one is ${WEZTERM_FACTS.latestRelease}.`,
    tabsAndSplits: "Both",
    devServers: "You script them in Lua",
    agents: "No agent status",
    alsoOn: "Windows, Linux, BSD",
    price: "Free, open source (MIT)",
    site: { href: "https://wezterm.org/", label: "Get WezTerm" },
  },
  {
    name: "Kitty",
    bestFor: "Working from the keyboard",
    why: "Tabs, several split layouts, and small add-on programs called kittens, all set in one file.",
    notFor: "you want a settings window, or you also work on Windows.",
    tabsAndSplits: "Both",
    devServers: "You write a session file",
    agents: "Alerts from both; status after one config line",
    alsoOn: "Linux, BSD",
    price: "Free, open source (GPL)",
    site: { href: "https://sw.kovidgoyal.net/kitty/", label: "Get Kitty" },
  },
  {
    name: "Alacritty",
    bestFor: "Keeping it minimal, usually with tmux",
    why: "Fast and small, with very little to learn. On a Mac it can open windows as tabs.",
    notFor: "you want split panes without learning tmux.",
    tabsAndSplits: "Tabs on Mac; no splits",
    devServers: "You type the commands",
    agents: "Nothing built in",
    alsoOn: "Windows, Linux, BSD",
    price: "Free, open source (Apache)",
    site: { href: "https://alacritty.org/", label: "Get Alacritty" },
  },
  {
    name: "Terminal.app",
    bestFor: "Nothing to install",
    why: "It's on every Mac already, with tabs, profiles and window groups you can reopen.",
    notFor:
      "you need two shells side by side in one window. Its split shows the same session twice.",
    tabsAndSplits: "Tabs; no second shell in a split",
    devServers: "You type the commands",
    agents: "Nothing built in",
    alsoOn: "Mac only",
    price: "Free with macOS",
    site: { href: "https://support.apple.com/guide/terminal/welcome/mac", label: "Terminal User Guide" },
  },
];
