import { Server } from "lucide-react";
import type { ConnectedPeer } from "../../peer/route";
import { LaptopIcon } from "../connections/LaptopIcon";

// A name up to this long is always shown whole.
const SHORT_NAME = 12;

/** The connected computer an agent works on, ahead of what its card says about
 *  the project. A long name gives way before the branch and the changes do. */
export function BoardCardComputer({ computer }: { computer: ConnectedPeer }) {
  const name = computer.alias;
  return (
    <span
      title={`Runs on ${name}`}
      className={`flex items-center gap-1 text-[var(--text-secondary)] ${
        name.length > SHORT_NAME ? "min-w-[15ch] shrink-[1000]" : "shrink-0"
      }`}
    >
      <span className="shrink-0">{computer.server ? <Server size={12} /> : <LaptopIcon size={12} />}</span>
      <span className="min-w-0 truncate">{name}</span>
    </span>
  );
}
