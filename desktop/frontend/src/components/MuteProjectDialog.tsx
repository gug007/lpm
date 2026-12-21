import { useEffect, useMemo, useRef, useState } from "react";
import { BellOff, CalendarClock, Sun } from "lucide-react";
import { useNow } from "../hooks/useNow";
import {
  LEVEL_LABEL,
  isMuted,
  mondayMorning,
  projectPolicy,
  type ProjectNotifyLevel,
} from "../projectNotify";
import { muteProject } from "../projectNotifyActions";
import { HOUR, MINUTE, clockLabel, whenInSentence } from "../sendLater/time";
import { MIN_DELAY, buildScale, dayMarks, snapTime } from "../sendLater/timeline";
import { enterHint } from "../shortcutHints";
import type { MuteRequest } from "../store/muteDialog";
import { useSettingsStore } from "../store/settings";
import { CHOICE_CHIP, CHOICE_CHIP_OFF, CHOICE_CHIP_ON, COMMIT_BUTTON, dayFlags } from "./sendLaterFlags";
import { SendLaterDatePanel } from "./SendLaterDatePanel";
import { SendLaterReadback } from "./SendLaterReadback";
import { SendLaterTimeline, type TimelineFlag } from "./SendLaterTimeline";
import { BTN_QUIET } from "./ui/buttons";
import { Modal } from "./ui/Modal";

interface MuteProjectDialogProps {
  request: MuteRequest;
  onClose: () => void;
}

const ICON = { size: 11, strokeWidth: 1.75 } as const;
const DURATIONS = [30 * MINUTE, HOUR, 2 * HOUR, 5 * HOUR, 8 * HOUR, 24 * HOUR];
const durationLabel = (ms: number) => (ms < HOUR ? `${ms / MINUTE}m` : `${ms / HOUR}h`);

const AFTER: Record<ProjectNotifyLevel, string> = {
  all: "Then its notifications are back on.",
  waiting: `Then it's back to ${LEVEL_LABEL.waiting}.`,
  off: "It's set to Off, so it stays quiet after, too.",
};

const chip = (on: boolean) => `${CHOICE_CHIP} tabular-nums ${on ? CHOICE_CHIP_ON : CHOICE_CHIP_OFF}`;

// Muting a project until any moment: the moment large on top (click it to type
// "90m" or "fri 10am"), the line from now to tomorrow morning to drag along or
// click a flag on, one-click lengths under it, and any day further out.
export function MuteProjectDialog({ request, onClose }: MuteProjectDialogProps) {
  const now = useNow(true, 30_000);
  const scale = useMemo(() => buildScale(now), [now]);
  const earliest = now + MIN_DELAY;
  const policy = projectPolicy(useSettingsStore.getState().projectNotify, request.name, request.original);
  const [value, setValue] = useState(() =>
    isMuted(policy, Date.now()) ? policy.mutedUntil! : snapTime(buildScale(Date.now()), Date.now() + HOUR),
  );
  // The earliest moment when the time was picked: one that was far enough ahead
  // then ("5m") stays good while the dialog is open.
  const [floor, setFloor] = useState(earliest);
  const [preview, setPreview] = useState<number | null>(null);
  const [panel, setPanel] = useState<"line" | "date">(() => (value > buildScale(Date.now()).end ? "date" : "line"));
  const rootRef = useRef<HTMLDivElement>(null);
  const shown = preview ?? value;
  const ready = value >= floor && value > now;

  const focusLine = () => rootRef.current?.querySelector<HTMLElement>("[role=slider]")?.focus();
  useEffect(() => {
    if (panel === "line") requestAnimationFrame(focusLine);
  }, [panel]);

  const mute = (until: number) => {
    if (until < floor || until <= Date.now()) return;
    muteProject(request, until);
    onClose();
  };

  const marks = useMemo(() => dayMarks(now, scale), [now, scale]);
  const flags = useMemo(() => {
    const { evening, morning } = dayFlags(marks, now);
    return [evening, morning].filter((f): f is TimelineFlag => f !== null && f.t > earliest);
  }, [marks, now, earliest]);

  const monday = mondayMorning(now);
  const lengths = DURATIONS.map((ms) => ({ ms, at: now + ms, on: Math.abs(value - (now + ms)) < MINUTE }));

  const choose = (at: number) => {
    setValue(at);
    setFloor(earliest);
  };

  const move = (at: number) => {
    choose(at);
    if (at > scale.end) setPanel("date");
  };

  return (
    <Modal
      open
      onClose={onClose}
      zIndexClassName="z-[60]"
      contentClassName="w-[480px] max-w-[calc(100vw-32px)] rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-2xl"
    >
      <div ref={rootRef} role="dialog" aria-label={`Mute ${request.label}`} className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
            <BellOff size={15} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[13px] font-semibold text-[var(--text-primary)]">Mute {request.label}</h3>
            <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--text-muted)]">
              No sounds, banners or toasts until then; its rows still show every state.{" "}
              {AFTER[policy.level ?? "all"]}
            </p>
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl bg-[var(--bg-secondary)]/60 px-3 pb-2 pt-2.5">
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="text-[12px] text-[var(--text-muted)]">Until</span>
            <SendLaterReadback
              at={shown}
              now={now}
              limitAt={null}
              onDone={focusLine}
              onTyped={(at) => move(at)}
            />
          </div>
          <span className="shrink-0 pt-1 text-right text-[10.5px] leading-snug text-[var(--text-muted)]">
            {panel === "line" ? "Drag the dot, or click the time to type one" : "Any day and time"}
          </span>
        </div>

        {panel === "line" ? (
          <SendLaterTimeline
            scale={scale}
            value={Math.min(value, scale.end)}
            lastUsedAt={null}
            flags={flags}
            onChange={choose}
            onPreview={setPreview}
            onPickFlag={(flag) => mute(flag.t)}
            onCommit={() => mute(value)}
            label="Mute until"
          />
        ) : (
          <SendLaterDatePanel
            value={value}
            onChange={choose}
            onBack={() => {
              setPanel("line");
              if (value > scale.end) choose(snapTime(scale, scale.end));
            }}
            onCommit={() => mute(value)}
          />
        )}

        <div role="radiogroup" aria-label="Mute for" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[11px] text-[var(--text-muted)]">For</span>
          {lengths.map(({ ms, at, on }) => (
            <button
              key={ms}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => move(at)}
              className={chip(on)}
            >
              {durationLabel(ms)}
            </button>
          ))}
          {monday !== null && (
            <>
            <span className="mx-0.5 h-4 w-px bg-[var(--border)]" />
            <button
              type="button"
              role="radio"
              aria-checked={value === monday}
              onClick={() => move(monday)}
              className={chip(value === monday)}
            >
              <Sun {...ICON} />
              Monday {clockLabel(monday)}
            </button>
            </>
          )}
        </div>

        <div className="mt-1 flex items-center gap-2 border-t border-[var(--border)] pt-3">
          {panel === "line" && (
            <button
              type="button"
              onClick={() => setPanel("date")}
              className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <CalendarClock size={12} strokeWidth={1.75} />
              Another day…
            </button>
          )}
          <div className="min-w-0 flex-1" />
          <button type="button" onClick={onClose} className={BTN_QUIET}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => mute(value)}
            disabled={!ready}
            className={COMMIT_BUTTON}
          >
            {ready ? `Mute until ${whenInSentence(value, now)}` : `Pick a time at least ${MIN_DELAY / MINUTE} min ahead`}
            {ready && <span className="text-[11px] opacity-70">{enterHint()}</span>}
          </button>
        </div>
      </div>
    </Modal>
  );
}
