"use client";

import { useState } from "react";
import { ClaudeBuilder } from "./claude-builder";
import { CLAUDE_DEFAULTS, type ClaudeOptions } from "./claude-script";
import { CodexBuilder } from "./codex-builder";
import { CODEX_DEFAULTS, type CodexState } from "./codex-items";
import { LayoutAgentTabs, panelId, tabId } from "./layout-agent-tabs";
import {
  encodeClaude,
  encodeCodex,
  isDefaultHash,
  type Agent,
  type SharedSetup,
} from "./layout-share-hash";
import { GENERATOR_ID, useShareHash } from "./layout-use-share-hash";

export default function Generator() {
  const [agent, setAgent] = useState<Agent>("claude");
  const [claude, setClaude] = useState<ClaudeOptions>(CLAUDE_DEFAULTS);
  const [codex, setCodex] = useState<CodexState>(CODEX_DEFAULTS);

  const apply = (setup: SharedSetup) => {
    setAgent(setup.agent);
    if (setup.agent === "claude" && setup.options) setClaude(setup.options);
    if (setup.agent === "codex" && setup.state) setCodex(setup.state);
  };

  const hash = agent === "codex" ? encodeCodex(codex) : encodeClaude(claude);
  useShareHash(agent === "claude" && isDefaultHash(hash) ? "" : hash, apply);

  return (
    <section
      id={GENERATOR_ID}
      aria-labelledby="generator-title"
      className="pb-16 sm:pb-20"
    >
      <span id="claude" aria-hidden />
      <span id="codex" aria-hidden />
      <h2 id="generator-title" className="sr-only">
        Statusline generator
      </h2>
      <div className="mx-auto max-w-6xl px-6">
        <div className="mb-10 flex justify-center">
          <LayoutAgentTabs value={agent} onChange={setAgent} />
        </div>
        <div
          id={panelId("claude")}
          role="tabpanel"
          aria-labelledby={tabId("claude")}
          hidden={agent !== "claude"}
        >
          <ClaudeBuilder options={claude} setOptions={setClaude} />
        </div>
        <div
          id={panelId("codex")}
          role="tabpanel"
          aria-labelledby={tabId("codex")}
          hidden={agent !== "codex"}
        >
          <CodexBuilder state={codex} setState={setCodex} />
        </div>
      </div>
    </section>
  );
}
