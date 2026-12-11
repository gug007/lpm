import { TerminalLine } from "@/components/terminal-line";
import { ReplicaProjectRow, type Row } from "@/components/home/before-after-project-row";
import { ASK_COLS, ASK_SCREEN } from "@/components/home/paired-devices-ask-screen";

// Everything is drawn in em of the screen's width, so the laptop scales with
// its column and the terminal always holds the capture's full 60 columns:
// Geist Mono advances 0.6em a character.
const SCREEN_W = 64;
const BEZEL = 0.55;
const SIDEBAR_W = 13;
const PAD = 1;
const TERM_EM = (SCREEN_W - 2 * BEZEL - SIDEBAR_W - 2 * PAD) / (ASK_COLS * 0.6);

const ROWS: Row[] = [
  { name: "saas-app", running: true, agent: { name: "Codex", state: "working", elapsed: "26s" } },
  {
    name: "auth-service",
    running: true,
    selected: true,
    agent: { name: "Claude", state: "waiting", elapsed: "8s", onScreen: true },
  },
  { name: "docs-site", running: false, agent: { name: "Claude Code", state: "done", elapsed: "52s" } },
  { name: "ml-pipeline", running: false },
];

const ACTIONS = ["go test", "+ Action"];
const TABS = ["All", "server :8080", "postgres :5432"];

// A MacBook running lpm on auth-service: the sidebar rings Claude's row as
// waiting on you, and its tab shows the question exactly as Claude Code draws
// it in the terminal.
export function AskMac() {
  return (
    <div className="@container w-full">
      <div style={{ fontSize: `calc(100cqw / ${SCREEN_W + 2})` }}>
        <div
          style={{ width: `${SCREEN_W}em`, padding: `${BEZEL}em ${BEZEL}em 0` }}
          className="mx-auto rounded-t-[1.1em] bg-[#111113] shadow-2xl shadow-gray-300/60 ring-1 ring-black/15 dark:shadow-black/60 dark:ring-[#3a3a3c]"
        >
          <div className="flex h-[40em] overflow-hidden rounded-t-[0.6em] bg-[#1a1a1a] text-[#cccccc]">
            <div
              style={{ width: `${SIDEBAR_W}em` }}
              className="flex shrink-0 flex-col border-r border-[#262626] bg-[#161616] px-[0.5em]"
            >
              <div className="flex h-[3em] shrink-0 items-center gap-[0.55em] px-[0.6em]">
                <span className="h-[0.8em] w-[0.8em] rounded-full bg-[#ff5f57]" />
                <span className="h-[0.8em] w-[0.8em] rounded-full bg-[#febc2e]" />
                <span className="h-[0.8em] w-[0.8em] rounded-full bg-[#28c840]" />
              </div>
              <span className="px-[0.7em] pb-[0.5em] text-[0.8em] font-semibold tracking-[0.12em] text-[#8a8a8a]">
                PROJECTS
              </span>
              <div className="flex flex-col gap-[0.15em]">
                {ROWS.map((row) => (
                  <ReplicaProjectRow key={row.name} row={row} />
                ))}
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex h-[3em] shrink-0 items-center gap-[0.5em] border-b border-[#2d2d2d] px-[1em]">
                <span className="mr-auto text-[1.2em] font-semibold text-[#e5e5e5]">
                  auth-service
                </span>
                <span className="rounded-[0.4em] bg-[#3a2a24] px-[0.6em] py-[0.2em] text-[0.9em] text-[#d97757]">
                  ✻ Claude
                </span>
                {ACTIONS.map((label) => (
                  <span
                    key={label}
                    className="rounded-[0.4em] border border-[#333333] px-[0.6em] py-[0.15em] text-[0.9em] text-[#b3b3b3]"
                  >
                    {label}
                  </span>
                ))}
                <span className="rounded-[0.4em] bg-[#f87171] px-[0.7em] py-[0.2em] text-[0.9em] font-medium text-white">
                  Stop
                </span>
              </div>
              <div className="flex h-[2.4em] shrink-0 items-center gap-[0.3em] border-b border-[#2d2d2d] px-[0.6em] font-mono text-[0.95em]">
                {TABS.map((tab) => (
                  <span key={tab} className="px-[0.6em] text-[#8e8e8e]">
                    {tab}
                  </span>
                ))}
                <span className="rounded-[0.4em] bg-[#1e3a5f] px-[0.6em] py-[0.1em] text-[#93c5fd]">
                  ✻ Claude
                </span>
              </div>
              <div
                className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden font-mono"
                style={{ padding: `0 ${PAD}em ${PAD}em`, fontSize: `${TERM_EM}em` }}
              >
                {ASK_SCREEN.map((l, i) => (
                  <TerminalLine key={i} line={l} size="leading-[1.45]" fallback="text-[#cccccc]" />
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="relative h-[1.1em] w-full rounded-b-[0.8em] bg-gradient-to-b from-[#e7e8ea] via-[#c9cbcd] to-[#9fa1a4] shadow-lg shadow-gray-400/30 dark:from-[#48484c] dark:via-[#333336] dark:to-[#1f1f22] dark:shadow-black/60">
          <span className="absolute left-1/2 top-0 h-[0.5em] w-[6em] -translate-x-1/2 rounded-b-[0.5em] bg-[#b7b9bc] dark:bg-[#28282b]" />
        </div>
      </div>
    </div>
  );
}
