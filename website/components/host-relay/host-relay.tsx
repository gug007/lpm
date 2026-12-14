"use client";

import { useRef } from "react";
import { PhoneFrame } from "@/components/home/paired-devices-phone-frame";
import { PhoneLock } from "@/components/home/paired-devices-phone-lock";
import { WatchReplica } from "@/components/home/paired-devices-watch";
import { HOSTS, STEPS, WAITING_PUSH, type HostKind } from "./host-relay-data";
import { RelayLaptop } from "./host-relay-laptop";
import { RelayMachine } from "./host-relay-machine";
import { RelayStation } from "./host-relay-station";
import { RelayWire } from "./host-relay-wire";
import { useHostRelay } from "./use-host-relay";

// One agent run on another machine, followed through a closing lid: while the
// laptop is open its questions come to the laptop, and once the lid is shut
// they go straight from that machine to the phone paired with it, and on to
// the watch. Opening the lid again finds the same session still running.
export function HostRelay({ host }: { host: HostKind }) {
  const ref = useRef<HTMLElement>(null);
  const { frame: f, seen } = useHostRelay(ref);
  const { name, sub } = HOSTS[host];

  return (
    <figure ref={ref} data-relay-still={seen ? undefined : ""}>
      <figcaption className="sr-only">
        {`An animation of Codex running on a ${name}. While the laptop's lid is open, Codex stops to ask for approval and lpm on the laptop raises a notification. Then the lid shuts and Codex keeps running on the ${name}. When it asks again, the question goes straight to lpm Link on the phone paired with the ${name}, and to the Apple Watch beside it, with Allow and Deny. Once it is answered, the lid opens and the laptop shows the same session, still running.`}
      </figcaption>
      <div aria-hidden="true" className="flex flex-col items-center lg:flex-row">
        <RelayStation
          label="Your laptop"
          sub={f.lidClosed ? "lid shut" : "lid open"}
          className="w-full max-w-[26rem] lg:w-[26rem] lg:shrink"
        >
          <RelayLaptop
            closed={f.lidClosed}
            waiting={f.wire === "laptop"}
            alert={f.laptopAlert}
            elapsed={f.elapsed}
          />
        </RelayStation>
        <RelayWire lit={f.wire === "laptop"} toward="start" />
        <RelayStation label={name} sub={sub}>
          <RelayMachine kind={host} waiting={f.wire !== "none"} />
        </RelayStation>
        <RelayWire lit={f.wire === "phone" || f.wire === "watch"} toward="end" />
        <div className="flex items-center">
          <RelayStation label="Your phone" sub="lpm Link">
            <PhoneFrame className="w-[14.5rem] [zoom:0.7]">
              <PhoneLock
                push={WAITING_PUSH}
                notified={f.phoneNotified}
                expanded={f.phoneExpanded}
                pressed={false}
              />
            </PhoneFrame>
          </RelayStation>
          <RelayWire flat lit={f.wire === "watch"} toward="end" />
          <RelayStation label="Your watch" sub="Apple Watch">
            <div className="py-7">
              <WatchReplica
                notified={f.watchNotified}
                expanded={f.watchExpanded}
                push={WAITING_PUSH}
              />
            </div>
          </RelayStation>
        </div>
      </div>
      <ol aria-hidden="true" className="mt-10 flex flex-wrap justify-center gap-2">
        {STEPS.map((step, i) => (
          <li
            key={step}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-300 ${
              i === f.step
                ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                : "bg-gray-100 text-gray-500 dark:bg-gray-800/60 dark:text-gray-400"
            }`}
          >
            {i + 1} · {step}
          </li>
        ))}
      </ol>
    </figure>
  );
}
