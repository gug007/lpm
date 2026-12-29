import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { MessageSquare, SquareTerminal } from "lucide-react";
import { agentTabViewChordLabel, setAgentTabView, useAgentTabView } from "../../conversation/agentTabView";
import { useHoverPopup } from "../../hooks/useHoverPopup";
import { useWideHeader } from "../../hooks/useWideHeader";
import type { AgentTabView } from "../../store/settings";
import { Tooltip } from "../ui/Tooltip";
import { ConversationViewsPopup } from "./ConversationViewsPopup";

const SIDES: { view: AgentTabView; label: string; icon: typeof SquareTerminal }[] = [
  { view: "terminal", label: "Terminal", icon: SquareTerminal },
  { view: "conversation", label: "Chat", icon: MessageSquare },
];

// Long enough that passing over Chat, or a click on the way elsewhere, doesn't flash the views.
export const VIEWS_OPEN_DELAY_MS = 300;

// Narrower than this, the tabs need the room more than the words do.
export const LABELS_MIN_PX = 600;

// Right of an agent tab's strip: its terminal or its
// conversation, the one showing lit and down to its icon. Resting on Chat, or ↓ on it, brings up
// how much of the work it can show, each one click away from the terminal too.
export function ConversationViewToggle() {
  const view = useAgentTabView();
  const groupRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLButtonElement>(null);
  const { open, show, hide, disarm, trigger, panel } = useHoverPopup(chatRef, VIEWS_OPEN_DELAY_MS);
  const [byKey, setByKey] = useState(false);
  const labeled = useWideHeader(groupRef, LABELS_MIN_PX);
  useEffect(() => {
    if (!open) setByKey(false);
  }, [open]);
  // Terminal loses its word and Chat gains one, which can slide Chat under the
  // pointer that just clicked Terminal.
  useLayoutEffect(() => {
    if (view === "terminal") disarm();
  }, [view, disarm]);
  const escape = () => {
    hide();
    if (byKey) chatRef.current?.focus();
  };
  const chat = {
    ref: chatRef,
    "aria-haspopup": true,
    "aria-expanded": open,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== "ArrowDown") return;
      event.preventDefault();
      setByKey(true);
      show();
    },
    ...trigger,
  } as const;
  return (
    <div
      ref={groupRef}
      role="group"
      aria-label="View"
      className="mr-1 flex shrink-0 items-center gap-0.5 rounded-[7px] bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] p-0.5"
    >
      {SIDES.map(({ view: side, label, icon: Icon }) => {
        const on = view === side;
        const isChat = side === "conversation";
        const worded = labeled && !on;
        return (
          <Tooltip
            key={side}
            content={
              <>
                {on ? label : `Show the ${label.toLowerCase()}`}
                <span className="ml-1 opacity-70">{agentTabViewChordLabel()}</span>
              </>
            }
            side="bottom"
            align="end"
            disabled={isChat || open}
          >
            <button
              type="button"
              aria-pressed={on}
              aria-label={label}
              onClick={() => {
                if (!isChat) hide();
                setAgentTabView(side);
              }}
              {...(isChat ? chat : {})}
              className={`flex h-[22px] items-center justify-center rounded-[5px] transition-colors ${
                worded ? "gap-1.5 px-2 text-[11.5px] font-medium" : "w-[26px]"
              } ${
                on
                  ? "bg-[var(--terminal-header-active)] text-[var(--terminal-tab-active)] shadow-sm"
                  : "text-[var(--terminal-header-text)] hover:text-[var(--terminal-tab-active)]"
              }`}
            >
              <Icon size={13} strokeWidth={1.75} aria-hidden="true" />
              {worded && label}
            </button>
          </Tooltip>
        );
      })}
      {open && (
        <ConversationViewsPopup anchorRef={groupRef} focused={byKey} hover={panel} onClose={hide} onEscape={escape} />
      )}
    </div>
  );
}
