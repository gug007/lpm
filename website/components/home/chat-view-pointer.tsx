import { memo } from "react";
import { RIPPLE_MS, type Spot } from "@/components/home/chat-view-timeline";

type Props = {
  spot: Spot;
  on: boolean;
  tip: boolean;
  ripple: number | null;
  instant: boolean;
};

// Where the pointer goes, from the window's own edges: the Chat cell of the
// view switch in the header, and the chat's message box.
const SPOTS: Record<Spot, { left: string; top: string }> = {
  rest: { left: "58%", top: "62%" },
  chat: { left: "calc(100% - 22px)", top: "17px" },
  composer: { left: "64px", top: "calc(100% - 30px)" },
};

const MOVE = "left 0.85s cubic-bezier(.45,0,.2,1), top 0.85s cubic-bezier(.45,0,.2,1), opacity 0.3s";

export const ChatViewPointer = memo(function ChatViewPointer({ spot, on, tip, ripple, instant }: Props) {
  const at = SPOTS[spot];
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {ripple !== null && (
        <span
          key={ripple}
          className="absolute h-8 w-8 rounded-full bg-white/60 opacity-0"
          style={{ ...at, animation: `cv-ripple ${RIPPLE_MS}ms ease-out forwards` }}
        />
      )}
      <span
        className="absolute top-[38px] right-1 rounded-md bg-[#0a0a0a] px-2 py-1 text-xs whitespace-nowrap text-[#f5f5f5] shadow-[0_6px_18px_rgba(0,0,0,0.35)]"
        style={{ opacity: tip ? 1 : 0, transition: instant ? "none" : "opacity 0.2s" }}
      >
        Show the chat
      </span>
      <svg
        width="22"
        height="26"
        viewBox="0 0 22 26"
        className="absolute -translate-x-[2px] -translate-y-[2px] drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]"
        style={{ ...at, opacity: on ? 1 : 0, transition: instant ? "none" : MOVE }}
      >
        <path
          d="M2 2 L2 20 L7 15.5 L10.5 23.5 L13.8 22 L10.4 14.2 L17 14.2 Z"
          fill="#ffffff"
          stroke="#111111"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
});
