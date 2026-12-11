import type { ReactNode } from "react";
import { BatteryFull, Signal, Wifi } from "lucide-react";

type Props = {
  className?: string;
  // Unlocked, the clock moves up into the status bar.
  clock?: boolean;
  children: ReactNode;
};

// iPhone 17 Pro proportions: bezel, side buttons, Dynamic Island, status bar
// and home indicator around whatever the screen shows. The width comes from
// className, and everything else follows it.
export function PhoneFrame({ className = "", clock = false, children }: Props) {
  return (
    <div className={`shrink-0 ${className}`}>
      <div className="relative aspect-[71.9/150] w-full rounded-[2.6rem] bg-gradient-to-b from-[#48484c] via-[#2b2b2e] to-[#48484c] p-[2px] shadow-xl shadow-gray-400/25 dark:shadow-black/70">
        <span className="absolute -left-[2px] top-[20%] h-5 w-[2px] rounded-l-sm bg-[#3a3a3c]" />
        <span className="absolute -left-[2px] top-[28%] h-9 w-[2px] rounded-l-sm bg-[#3a3a3c]" />
        <span className="absolute -left-[2px] top-[37%] h-9 w-[2px] rounded-l-sm bg-[#3a3a3c]" />
        <span className="absolute -right-[2px] top-[33%] h-12 w-[2px] rounded-r-sm bg-[#3a3a3c]" />
        <div className="h-full rounded-[2.5rem] bg-black p-1">
          <div className="relative flex h-full flex-col overflow-hidden rounded-[2.3rem] bg-[#1a1a1a]">
            <div
              className={`absolute inset-x-0 top-0 z-10 flex items-center px-5 pt-2.5 ${
                clock ? "justify-between" : "justify-end"
              }`}
            >
              {clock && (
                <span className="text-[10px] font-semibold tabular-nums text-gray-100">
                  9:41
                </span>
              )}
              <span className="absolute left-1/2 top-1.5 flex h-5 w-16 -translate-x-1/2 items-center justify-end rounded-full bg-black pr-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16222e]" />
              </span>
              <span className="flex items-center gap-1 text-gray-100">
                <Signal className="h-2.5 w-2.5" strokeWidth={2.5} />
                <Wifi className="h-2.5 w-2.5" strokeWidth={2.5} />
                <BatteryFull className="h-3.5 w-3.5" strokeWidth={1.5} />
              </span>
            </div>
            {children}
            <div className="absolute inset-x-0 bottom-0 flex justify-center pb-1.5">
              <span className="h-1 w-20 rounded-full bg-white/25" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
