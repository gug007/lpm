import type { ReactNode } from "react";
import { ArrowUp, ChevronLeft, Ellipsis } from "lucide-react";
import { TerminalLine, type Line } from "@/components/terminal-line";
import { LIGHT, PROJECTS } from "@/components/home/paired-devices-data";
import { PhoneHandoff } from "@/components/home/paired-devices-phone-handoff";
import { PhoneFrame } from "@/components/home/paired-devices-phone-frame";
import { PhoneLock } from "@/components/home/paired-devices-phone-lock";

type Props = {
  className?: string;
  open: boolean;
  controlled: boolean;
  notified: boolean;
  expanded: boolean;
  pressed: boolean;
  visible: Line[];
  status: ReactNode;
  typed: string;
  isTyping: boolean;
};

const KEYS = ["esc", "tab", "⌃C", "⏎"];

// The phone running lpm Link: the lock screen until the push arrives, then the
// terminal it opens, with the app's composer under it while the phone is the
// one in control.
export function PhoneReplica({
  className = "",
  open,
  controlled,
  notified,
  expanded,
  pressed,
  visible,
  status,
  typed,
  isTyping,
}: Props) {
  return (
    <PhoneFrame className={`w-[14.5rem] ${className}`} clock={open}>
      {open ? (
        <>
          <div className="relative mt-8 flex items-center justify-between px-2.5 pb-1.5">
            <span className="flex items-center text-[10px] text-[#0a84ff]">
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.5} />
              {PROJECTS[0].name}
            </span>
            <span className="absolute left-1/2 -translate-x-1/2 text-[11px] font-semibold text-gray-100">
              claude
            </span>
            <Ellipsis className="h-3.5 w-3.5 text-[#0a84ff]" />
          </div>

          {controlled ? (
            <>
              {/* Right edge fades so the narrow screen clips long lines
                  gracefully. */}
              <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden px-3 pb-2 font-mono text-[10px] leading-5 [mask-image:linear-gradient(to_right,#000_84%,transparent)] [-webkit-mask-image:linear-gradient(to_right,#000_84%,transparent)]">
                {visible.map((l, i) => (
                  <TerminalLine key={i} line={l} size="text-[10px]" fallback={LIGHT} />
                ))}
                {status}
              </div>

              <div className="border-t border-white/[0.06] px-2 pb-4 pt-1.5">
                <div className="flex gap-1">
                  {KEYS.map((k) => (
                    <span
                      key={k}
                      className="rounded bg-white/[0.08] px-1.5 py-px font-mono text-[8px] text-gray-300"
                    >
                      {k}
                    </span>
                  ))}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span
                    className={`flex min-h-7 min-w-0 flex-1 items-center rounded-[14px] border px-2.5 py-1 text-[10px] leading-snug transition-colors ${
                      isTyping
                        ? "border-white/25 bg-white/[0.06]"
                        : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    {isTyping ? (
                      <>
                        <span className="min-w-0 text-gray-100">
                          {typed}
                          <span className="ml-px inline-block h-3 w-px bg-[#0a84ff] align-middle [animation:pd-blink_1s_steps(1)_infinite]" />
                        </span>
                      </>
                    ) : (
                      <span className="text-gray-500">Message</span>
                    )}
                  </span>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors ${
                      isTyping
                        ? "bg-white text-black"
                        : "bg-white/[0.12] text-white/35"
                    }`}
                  >
                    <ArrowUp className="h-3 w-3" strokeWidth={3} />
                  </span>
                </div>
              </div>
            </>
          ) : (
            <PhoneHandoff />
          )}
        </>
      ) : (
        <PhoneLock
          notified={notified}
          expanded={expanded}
          pressed={pressed}
        />
      )}
    </PhoneFrame>
  );
}
