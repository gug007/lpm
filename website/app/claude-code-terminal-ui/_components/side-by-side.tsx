"use client";

import { useState } from "react";
import { ShortcutLabel } from "@/components/shortcut-label";
import { AgentSwitch } from "./agent-switch";
import { ChatPane } from "./chat-pane";
import { LpmTabBar, type PaneView } from "./lpm-tab-bar";
import { CHAT_SESSIONS, type ChatAgent } from "./session-chat";
import { TERMINAL_LINES } from "./session-terminal";
import { TerminalPane } from "./terminal-pane";
import { WindowFrame } from "./window-frame";

const LABEL = "mb-2.5 text-[13px] font-semibold text-gray-500 dark:text-gray-400";

// One session in two windows: the CLI in a plain terminal, and the same turns
// in lpm, where the tab can flip back to its terminal.
export function SideBySide() {
  const [agent, setAgent] = useState<ChatAgent>("claude");
  const [view, setView] = useState<PaneView>("chat");
  const session = CHAT_SESSIONS[agent];
  const lines = TERMINAL_LINES[agent];
  const lastTurn = session.turns[session.turns.length - 1];

  return (
    <section id="side-by-side" aria-label="Terminal and chat view side by side" className="scroll-mt-20 pb-16 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <AgentSwitch agent={agent} onAgent={setAgent} />
        <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-6">
          <figure className="min-w-0">
            <figcaption className={LABEL}>{session.name} in a plain terminal</figcaption>
            <WindowFrame title={`saas-app — ${agent}`}>
              <TerminalPane lines={lines} label={`${session.name} terminal`} />
            </WindowFrame>
          </figure>
          <figure className="min-w-0">
            <figcaption className={LABEL}>The same session in lpm&apos;s chat view</figcaption>
            <WindowFrame
              title="saas-app"
              bar={<LpmTabBar agent={agent} onAgent={setAgent} view={view} onView={setView} />}
            >
              {view === "chat" ? (
                <ChatPane key={agent} session={session} />
              ) : (
                <TerminalPane lines={lines} label={`${session.name} terminal in lpm`} />
              )}
            </WindowFrame>
          </figure>
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          Same two prompts on both sides. Press Copy under a reply to take its text, or open &ldquo;Worked{" "}
          {lastTurn.worked}&rdquo; to see every step. In the app, <ShortcutLabel mac="⌘⇧Y" /> flips a tab between its
          terminal and its chat.
        </p>
      </div>
    </section>
  );
}
