"use client";

import { useRef } from "react";
import { SyncLink } from "@/components/home/paired-devices-link";
import { usePairedDevicesLoop } from "@/components/home/paired-devices-loop";
import { MacReplica } from "@/components/home/paired-devices-mac";
import { MotionToggle } from "@/components/home/paired-devices-pause";
import { PhoneReplica } from "@/components/home/paired-devices-phone";
import { DeviceStatus } from "@/components/home/paired-devices-status";
import { WatchReplica } from "@/components/home/paired-devices-watch";

type Props = {
  paused: boolean;
  onTogglePause: () => void;
  summary: string;
};

export function PhoneScene({
  paused,
  onTogglePause,
  summary,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const {
    reduced,
    visible,
    typed,
    isTyping,
    working,
    owner,
    phoneOpen,
    notified,
    expanded,
    tap,
  } = usePairedDevicesLoop(ref, paused);
  const status = <DeviceStatus working={working} />;

  return (
    <div ref={ref}>
      <p className="sr-only">{summary}</p>

      {/* On a phone the iPhone overlaps the Mac's corner instead of
          stacking under it, so both devices fit on one screen. */}
      <div className="relative">
        <div
          aria-hidden="true"
          className="relative block h-[27.5rem] sm:flex sm:h-auto sm:flex-row sm:items-center sm:justify-center"
        >
          <div className="pointer-events-none absolute -inset-x-8 -inset-y-10 bg-grid" />
          <MacReplica
            className="max-sm:w-[86%]"
            controlled={owner === "mac"}
            taking={tap === "mac"}
            visible={visible}
            status={status}
            working={working}
          />
          <SyncLink animate={!reduced && !paused} />
          <div className="relative shrink-0 max-sm:absolute max-sm:right-0 max-sm:top-24 max-sm:origin-top-right max-sm:scale-[0.68]">
            <PhoneReplica
              open={phoneOpen}
              controlled={owner === "phone"}
              notified={notified}
              expanded={expanded}
              pressed={tap === "notification"}
              visible={visible}
              status={status}
              typed={typed}
              isTyping={isTyping}
            />
            <WatchReplica
              className="absolute -left-[4.75rem] -bottom-6 max-sm:hidden"
              notified={notified}
              expanded={expanded}
            />
          </div>
        </div>
        {!reduced && (
          <MotionToggle
            paused={paused}
            onToggle={onTogglePause}
            className="absolute bottom-0 left-0 sm:left-auto sm:right-0 sm:-bottom-14 lg:bottom-0"
          />
        )}
      </div>

    </div>
  );
}
