import {
  CLAUDE_SQUAD_FACTS,
  CONDUCTOR_FACTS,
  HERDR_FACTS,
  ORCA_FACTS,
  PANE_FACTS,
  PASEO_FACTS,
  type RivalSource,
  T3_CODE_FACTS,
  WARP_FACTS,
} from "@/lib/rival-facts";
import { BUILT_INS } from "./built-ins-data";

const T3_CODE_PAGES = ["t3.codes/", "pingdotgg/t3code", "thread-sidebar.md", "mobile-notifications.md"];
const CONDUCTOR_PAGES = ["installation", "cloud/faq", "conductor.build/", "changelog"];

const pages = (sources: RivalSource[], endings: string[]) =>
  sources.filter((source) => endings.some((end) => source.href.endsWith(end)));

// Every page the facts here were read on, the day in APPS_CHECKED.
export const APP_SOURCES: RivalSource[] = [
  ...ORCA_FACTS.sources.filter((source) => !source.href.endsWith("orca-yaml")),
  {
    href: "https://orca.dev/docs/model/agents-sessions",
    label: "its agent status docs",
  },
  { href: "https://orca.dev/docs/notifications", label: "its notification docs" },
  {
    href: "https://orca.dev/docs/cli/orchestration",
    label: "its orchestration docs",
  },
  {
    href: "https://orca.dev/docs/recipes/parallel-agents",
    label: "its guide to racing agents",
  },
  ...pages(T3_CODE_FACTS.sources, T3_CODE_PAGES),
  {
    href: "https://github.com/pingdotgg/t3code/blob/main/docs/user/subagents.md",
    label: "its subagents guide",
  },
  {
    href: "https://github.com/pingdotgg/t3code/blob/main/docs/user/faq.md",
    label: "its FAQ",
  },
  ...pages(CONDUCTOR_FACTS.sources, CONDUCTOR_PAGES),
  {
    href: "https://www.conductor.build/docs/reference/remote-control",
    label: "its remote control docs",
  },
  { href: "https://cmux.com/", label: "cmux's homepage" },
  { href: "https://cmux.com/pricing", label: "its pricing page" },
  { href: "https://cmux.com/tui", label: "its cmux TUI page" },
  { href: "https://github.com/manaflow-ai/cmux", label: "the cmux repository" },
  ...HERDR_FACTS.sources,
  ...PANE_FACTS.sources.slice(0, 3),
  {
    href: "https://runpane.com/download/android",
    label: "its Android download page",
  },
  ...PASEO_FACTS.sources,
  { href: "https://paseo.sh/docs/workspaces", label: "its workspace docs" },
  ...WARP_FACTS.sources,
  {
    href: "https://docs.warp.dev/agents/capabilities/agent-notifications/",
    label: "its notification docs",
  },
  ...CLAUDE_SQUAD_FACTS.sources,
  ...BUILT_INS.map(({ href, name }) => ({ href, label: name })),
  {
    href: "https://learn.chatgpt.com/docs/changelog",
    label: "the Codex changelog",
  },
];
