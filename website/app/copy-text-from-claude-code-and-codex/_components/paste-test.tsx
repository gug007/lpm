"use client";

import { useState } from "react";
import { AgentSwitch } from "@/app/claude-code-terminal-ui/_components/agent-switch";
import { CHAT_SESSIONS, type ChatAgent } from "@/app/claude-code-terminal-ui/_components/session-chat";
import { SectionHeader } from "@/components/section-header";
import { ChatCopyPane } from "./chat-copy-pane";
import { ClipboardPreview, type Clip } from "./clipboard-preview";
import { CopyWindow } from "./copy-window";
import { MARKER, terminalText } from "./sample-reply";
import { TerminalCopyPane, type CopyHandler } from "./terminal-copy-pane";

const LABEL = "mb-2.5 text-[13px] font-semibold text-gray-500 dark:text-gray-400";

const sampleClip = (agent: ChatAgent): Clip => ({
  source: "Copied from the terminal",
  text: terminalText(agent),
  reached: false,
  sample: true,
});

// One reply, copied from a terminal and from lpm's chat view, with what each
// copy would paste laid out underneath.
export function PasteTest() {
  const [agent, setAgent] = useState<ChatAgent>("claude");
  const [clip, setClip] = useState<Clip>(() => sampleClip("claude"));
  const name = CHAT_SESSIONS[agent].name;

  // A selection copies itself; a button writes the clipboard here.
  const onCopy: CopyHandler = (source, text, opts) => {
    const write = opts?.selection ? Promise.resolve() : navigator.clipboard?.writeText(text);
    setClip({ source, text, reached: !!write });
    write?.catch(() => setClip({ source, text, reached: false }));
  };

  const switchAgent = (next: ChatAgent) => {
    setAgent(next);
    setClip(sampleClip(next));
  };

  return (
    <section id="paste-test" className="scroll-mt-20 pt-10 pb-16 sm:pt-12 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeader
          className="mb-8"
          eyebrow="Try it"
          title="The paste test"
          description={`The same ${name} reply in a terminal and in lpm. Copy it from either window and see what you'd paste.`}
        />
        <AgentSwitch agent={agent} onAgent={switchAgent} />
        <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-6">
          <figure className="flex min-w-0 flex-col">
            <figcaption className={LABEL}>{name} in a plain terminal</figcaption>
            <CopyWindow title={`saas-app — ${agent}`}>
              <TerminalCopyPane agent={agent} onCopy={onCopy} />
            </CopyWindow>
          </figure>
          <figure className="flex min-w-0 flex-col">
            <figcaption className={LABEL}>The same reply in lpm&apos;s chat view</figcaption>
            <CopyWindow title="saas-app">
              <ChatCopyPane key={agent} agent={agent} onCopy={onCopy} />
            </CopyWindow>
          </figure>
        </div>
        <ClipboardPreview clip={clip} marker={MARKER[agent]} />
      </div>
    </section>
  );
}
