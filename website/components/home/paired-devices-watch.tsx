import Image from "next/image";
import { ANSWER_PUSH, type Push } from "@/components/home/paired-devices-data";

type Props = {
  className?: string;
  notified: boolean;
  expanded: boolean;
  push?: Push;
};

// Apple Watch beside the locked iPhone: the face, then the same lpm alert the
// phone passes on to it, scrolled down to its buttons once the alert opens up.
// Handling it on the phone clears it here too.
export function WatchReplica({
  className = "",
  notified,
  expanded,
  push = ANSWER_PUSH,
}: Props) {
  return (
    <div className={className}>
      <div className="relative h-[8.5rem] w-[7.25rem]">
        <span className="absolute left-1/2 -top-7 h-8 w-[4.75rem] -translate-x-1/2 rounded-t-[1.5rem] bg-gradient-to-b from-transparent to-[#2b2b2e]" />
        <span className="absolute left-1/2 -bottom-7 h-8 w-[4.75rem] -translate-x-1/2 rounded-b-[1.5rem] bg-gradient-to-t from-transparent to-[#2b2b2e]" />
        <span className="absolute -right-[5px] top-[2.1rem] h-6 w-[6px] rounded-r-md bg-gradient-to-b from-[#6a6a6e] to-[#2b2b2e]" />
        <span className="absolute -right-[3px] top-[4.75rem] h-7 w-[3px] rounded-r-sm bg-[#3a3a3c]" />
        <div className="relative h-full w-full rounded-[2.2rem] bg-gradient-to-b from-[#48484c] via-[#2b2b2e] to-[#48484c] p-[2px] shadow-xl shadow-gray-400/30 dark:shadow-black/70">
          <div className="h-full rounded-[2.1rem] bg-black p-[7px]">
            <div className="relative h-full overflow-hidden rounded-[1.6rem] bg-black">
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-300 ${
                  notified ? "opacity-0" : "opacity-100"
                }`}
              >
                <span className="text-[8px] font-semibold uppercase tracking-wider text-[#ff9f0a]">
                  Tue 9
                </span>
                <span className="text-[30px] font-semibold leading-none tabular-nums text-white">
                  9:41
                </span>
              </div>
              <div
                className={`absolute inset-0 transition-opacity duration-300 ${
                  notified ? "opacity-100" : "opacity-0"
                }`}
              >
                <div
                  className={`flex flex-col px-2.5 pt-2.5 transition-transform duration-500 ${
                    expanded ? "-translate-y-[2.4rem]" : "translate-y-0"
                  }`}
                >
                  <span className="flex items-center justify-between">
                    <Image
                      src="/icon.png"
                      alt=""
                      width={14}
                      height={14}
                      className="h-3.5 w-3.5 rounded-full bg-gray-700 p-px"
                    />
                    <span className="text-[7px] text-gray-400">
                      {push.time}
                    </span>
                  </span>
                  <span className="mt-1 truncate text-[9px] font-semibold text-white">
                    {push.title}
                  </span>
                  <span className="truncate text-[8px] text-gray-300">
                    {push.subtitle}
                  </span>
                  <span className="mt-0.5 line-clamp-3 text-[8px] leading-[1.3] text-gray-400">
                    {push.body}
                  </span>
                  {push.actions?.slice(0, 2).map((action) => (
                    <span
                      key={action}
                      className="mt-1.5 text-balance rounded-full bg-[#2c2c2e] px-2 py-1 text-center text-[8px] font-medium leading-tight text-white"
                    >
                      {action}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
