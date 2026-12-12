import type { ReactNode } from "react";
import type { AgentSessionProvider } from "../../agentSession";
import { stopKeys } from "../../agentStop";
import { providerMeta } from "../../agentStatus";
import { agentTabViewChordLabel } from "../../conversation/agentTabView";
import { isMac } from "../../platform";
import { enterHint, primaryHint } from "../../shortcutHints";
import { Combo } from "../KeyCombo";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { FAINT_FILL } from "./conversationScope";

const CAP = `inline-flex h-[22px] min-w-[22px] items-center justify-center whitespace-nowrap rounded-[5px] px-1.5 font-sans text-[12px] font-medium leading-none text-[var(--text-secondary)] ${FAINT_FILL} shadow-[inset_0_-1px_0_color-mix(in_srgb,var(--text-primary)_16%,transparent)]`;
const PLUS = "text-[10px] text-[var(--text-muted)]";

// Off macOS the keys are spelled out (Ctrl+Alt+Shift+Y), so they get a wider
// column to line the actions up.
const KEYS_WIDTH = isMac ? "w-[88px]" : "w-[160px]";
const CARD_WIDTH = isMac ? "max-w-[640px]" : "max-w-[720px]";

const shortcuts = () => [
  { keys: enterHint(), does: "Send" },
  { keys: enterHint({ shift: true }), does: "New line" },
  { keys: "↑", does: "Earlier prompts" },
  { keys: "@", does: "Add a file" },
  { keys: "/", does: "Commands" },
  { keys: primaryHint("v"), does: "Paste a screenshot" },
  { keys: stopKeys(true), does: "Stop the agent" },
  { keys: agentTabViewChordLabel(), does: "Show the terminal" },
  { keys: "Right-click", does: "Quote or resend" },
];

// A conversation with nothing said yet: the keys the message box and this view
// answer to, in place of an empty pane, under what it can start from.
export function ConversationKeys({ agent, children }: { agent: AgentSessionProvider; children?: ReactNode }) {
  return (
    <div className={`mx-auto flex w-full ${CARD_WIDTH} flex-col gap-5 px-8 py-10`}>
      <div className="flex flex-col gap-1.5">
        <p className="flex items-center gap-2.5 text-[15px] font-semibold text-[var(--text-primary)]">
          <AgentGlyph agent={agent} size={18} />
          Ready when you are
        </p>
        <p className="text-[12.5px] text-[var(--text-muted)]">
          What you ask and what {providerMeta(agent).short} answers shows up here.
        </p>
      </div>
      {children}
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-7 gap-y-2.5">
        {shortcuts().map(({ keys, does }) => (
          <div key={does} className="flex items-center gap-3">
            <dt className={`flex shrink-0 ${KEYS_WIDTH}`}>
              <Combo label={keys} capClassName={CAP} plusClassName={PLUS} />
            </dt>
            <dd className="text-[13px] text-[var(--text-secondary)]">{does}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
