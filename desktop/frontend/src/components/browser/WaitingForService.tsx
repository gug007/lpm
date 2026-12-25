import { Play } from "lucide-react";
import { ClockIcon } from "../icons";
import type { PageTones } from "./pageTones";

interface WaitingForServiceProps {
  service: string;
  /** The server as the project knows it, such as "localhost:3000". */
  server: string;
  /** False once the service stopped before it answered. */
  up: boolean;
  tones: PageTones;
  onStart: () => void;
  onCancel: () => void;
}

/** The page area while a service that was started has yet to answer. */
export function WaitingForService({ service, server, up, tones, onStart, onCancel }: WaitingForServiceProps) {
  const button = `flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium outline-none transition-colors focus-visible:ring-1 focus-visible:ring-current ${tones.button}`;
  return (
    <div className="absolute inset-0 flex select-none flex-col items-center justify-center gap-4 overflow-y-auto px-6 py-4 text-center">
      <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${tones.badge}`}>
        <ClockIcon size={28} />
      </div>
      <div role="status" className="flex flex-col gap-1.5">
        <span className={`text-[15px] font-semibold tracking-tight ${tones.title}`}>
          {up ? `Waiting for ${service}` : `${service} isn't running`}
        </span>
        <span className={`text-xs ${tones.sub}`}>
          {up
            ? `${server} isn't answering yet. The page opens here as soon as it does.`
            : `It stopped before ${server} answered.`}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {!up && (
          <button type="button" className={button} onClick={onStart}>
            <Play size={12} />
            Start {service}
          </button>
        )}
        <button type="button" className={button} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
