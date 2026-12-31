import { Download, LoaderCircle, X } from "lucide-react";
import { useCloudVoiceOffer } from "../hooks/useCloudVoiceOffer";
import { closeVoiceOffer, useVoiceOffer } from "../store/voiceOffer";
import { installAndRead, OFFER_DETAIL, OFFER_TITLE, readWithCloud } from "../tts/voiceOffer";
import { installingWords, useKokoroEngines } from "./settings/kokoroEngine";
import { LOCAL_COMMANDS } from "./settings/machineCommands";
import { Tooltip } from "./ui/Tooltip";

const BUTTON =
  "shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-[background-color,opacity]";

// Where the player goes, when there's no voice to read with yet: what getting
// one takes, and the cloud voice that could read this now. While it installs,
// how far along that is; the reply is read once it's done.
export function ReadAloudOffer({ compact = false }: { compact?: boolean }) {
  const chars = useVoiceOffer((s) => s.pending?.spoken.text.length ?? 0);
  const wanted = useVoiceOffer((s) => s.wanted);
  const installing = useKokoroEngines((s) => s.status.get(LOCAL_COMMANDS) === "installing");
  const progress = useKokoroEngines((s) => s.progress);
  const cloud = useCloudVoiceOffer(chars);
  const waits = wanted && installing;
  const Icon = waits ? LoaderCircle : Download;

  return (
    <div role="group" aria-label={OFFER_TITLE} className="@container relative min-w-0 flex-1">
      <div
        className={`flex items-center gap-2 whitespace-nowrap text-[12px] text-[var(--composer-fg-muted)] ${compact ? "" : "h-9 pl-3 pr-1"}`}
      >
        <Icon
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-[var(--composer-fg)] ${waits ? "animate-spin" : ""}`}
        />
        <span className="min-w-0 truncate font-medium text-[var(--composer-fg)]">{waits ? "Getting the voice" : OFFER_TITLE}</span>
        <span role="status" className={`min-w-0 shrink-[2] truncate tabular-nums ${waits ? "" : "hidden @xl:inline"}`}>
          {waits ? installingWords(progress) : OFFER_DETAIL}
        </span>
        <span className="flex-1" />
        {!waits && (
          <button
            type="button"
            title={OFFER_DETAIL}
            onClick={() => void installAndRead()}
            className={`${BUTTON} bg-[var(--composer-fg)] text-[var(--composer-surface)] hover:opacity-85`}
          >
            Install and read
          </button>
        )}
        {cloud && (
          <button
            type="button"
            onClick={() => void readWithCloud(cloud.engine)}
            className={`${BUTTON} bg-[color-mix(in_srgb,var(--composer-fg)_8%,transparent)] text-[var(--composer-fg)] hover:bg-[color-mix(in_srgb,var(--composer-fg)_14%,transparent)]`}
          >
            Use {cloud.name} · {cloud.cost}
          </button>
        )}
        <Tooltip content="Close">
          <button
            type="button"
            aria-label="Close"
            onClick={closeVoiceOffer}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--composer-fg-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--composer-fg)_10%,transparent)] hover:text-[var(--composer-fg)]"
          >
            <X size={13} aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
      {!compact && (
        <div aria-hidden="true" className="h-0.5 bg-[var(--composer-border)]">
          {waits && progress && (
            <div
              className="h-full bg-[var(--accent-blue)] transition-[width] duration-500"
              style={{ width: `${progress.percent}%` }}
            />
          )}
        </div>
      )}
    </div>
  );
}
