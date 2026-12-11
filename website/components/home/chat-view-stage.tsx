import type { ChatLayer, Frame } from "@/components/home/chat-view-timeline";
import { ChatViewChat } from "@/components/home/chat-view-chat";
import { ChatViewPointer } from "@/components/home/chat-view-pointer";
import { ChatViewTerminal } from "@/components/home/chat-view-terminal";

type Props = {
  frame: Frame;
  ripple: number | null;
  instant: boolean;
};

const EASE = "cubic-bezier(.4,0,.2,1)";
const TILT = "rotateX(54deg) rotateZ(-30deg) scale(.72)";

// How high the chat floats above the terminal; --cv-lift is smaller on narrow
// screens, where the same height would look twice as far. Lifted, it also
// slides up a little, so the terminal's lower edge shows beneath it.
const LAYER: Record<ChatLayer, { transform: string; opacity: number }> = {
  away: { transform: "translate3d(8%, -24%, calc(var(--cv-lift) * 2))", opacity: 0 },
  lifted: { transform: "translate3d(8%, -24%, var(--cv-lift))", opacity: 1 },
  down: { transform: "translate3d(0, 0, 1px)", opacity: 1 },
};

// Each layer's name sits where the other layer leaves it showing in the tilt.
const TAG =
  "pointer-events-none absolute left-4 rounded-full bg-white px-3 py-1 text-sm font-semibold text-gray-900 shadow-md";

// The terminal and the chat as two layers of one session. Tilted, the chat
// floats above the terminal; flat, it lies on it and is all you see.
export function ChatViewStage({ frame, ripple, instant }: Props) {
  const layer = LAYER[frame.chat];
  const tag = { opacity: frame.tags ? 1 : 0, transition: instant ? "none" : "opacity 0.4s" };
  return (
    <div
      className="relative h-[22rem] [--cv-lift:90px] [perspective:2400px] sm:h-[25rem] lg:h-[30rem] lg:[--cv-lift:150px]"
      style={{ opacity: frame.fade ? 0 : 1, transition: "opacity 0.4s" }}
    >
      <div
        className="absolute inset-0 [transform-style:preserve-3d]"
        style={{
          transform: frame.tilt ? TILT : "none",
          transition: instant ? "none" : `transform 1.1s ${EASE}`,
        }}
      >
        <div className="absolute inset-0">
          <ChatViewTerminal
            draft={frame.termDraft}
            turn1={frame.turn1}
            turn2={frame.turn2}
            busy={frame.busy}
          />
          <span className={`${TAG} bottom-5`} style={tag}>
            Terminal
          </span>
        </div>
        <div
          className="absolute inset-0"
          style={{
            ...layer,
            pointerEvents: "none",
            transition: instant ? "none" : `transform 1.1s ${EASE}, opacity 0.6s`,
          }}
        >
          <ChatViewChat
            draft={frame.chatDraft}
            turn1={frame.turn1}
            turn2={frame.turn2}
            busy={frame.busy}
            focus={frame.focus}
          />
          <span className={`${TAG} top-12`} style={tag}>
            Chat
          </span>
        </div>
      </div>
      <ChatViewPointer
        spot={frame.pointer}
        on={frame.pointerOn}
        tip={frame.tip}
        ripple={ripple}
        instant={instant}
      />
    </div>
  );
}
