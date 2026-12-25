import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, Gauge, Repeat2 } from "lucide-react";
import type { SendLaterPicker } from "../hooks/useComposerSendLater";
import { useLimitReset } from "../hooks/useLimitReset";
import { useStayAwake } from "../hooks/useStayAwake";
import { useTimePicker } from "../hooks/useTimePicker";
import { useTypedTime } from "../hooks/useTypedTime";
import { peerSlugOf } from "../peer/markers";
import { peerAlias, usePeerState } from "../peer/usePeerState";
import { useOverlay } from "../store/overlay";
import { clockChoice, type LastChoice } from "../sendLater/lastChoice";
import type { LimitAgent } from "../sendLater/limitReset";
import { promptPreview } from "../sendLater/preview";
import { REPEAT_CHOICES, withRepeat } from "../sendLater/repeat";
import { MINUTE, clockLabel, scheduleButtonLabel, shortWhenLabel } from "../sendLater/time";
import { MIN_DELAY, dayMarks, snapTime } from "../sendLater/timeline";
import type { ScheduledPromptKind } from "../store/sendLater";
import { SendLaterAwakeLine } from "./SendLaterAwakeLine";
import { SendLaterDatePanel } from "./SendLaterDatePanel";
import { SendLaterFooterButton as FooterButton } from "./SendLaterFooterButton";
import { SendLaterReadback } from "./SendLaterReadback";
import { TIME_FIELD_ID } from "./SendLaterTimeField";
import { SendLaterTimeline, type TimelineFlag } from "./SendLaterTimeline";
import { CHOICE_CHIP, CHOICE_CHIP_OFF, CHOICE_CHIP_ON, COMMIT_BUTTON, dayFlags } from "./sendLaterFlags";
import { enterHint } from "../shortcutHints";

interface SendLaterPopoverProps {
  // The prompt box it hangs above, right-aligned with it.
  anchorRef: RefObject<HTMLElement | null>;
  picker: SendLaterPicker;
  projectName: string;
  agent: LimitAgent | null;
  // The terminal the prompt goes to, when known: its own Claude account.
  terminalId?: string;
  onPick: (at: number, kind: ScheduledPromptKind, choice: LastChoice | null, repeatMs: number) => void;
  // Whether focus should go back to the input: yes for Escape, no for a click
  // somewhere else, which already put focus where the user wanted it.
  onClose: (refocus: boolean) => void;
}

const MAX_WIDTH = 480;
const GAP = 8;
const NUDGE = 30 * MINUTE;
const ICON = { size: 11, strokeWidth: 1.75 } as const;

// Choosing when a prompt goes out: a readback of the moment on top, the line
// from now to tomorrow morning with its flags, and the button that names it.
export function SendLaterPopover({ anchorRef, picker, projectName, agent, terminalId, onPick, onClose }: SendLaterPopoverProps) {
  const time = useTimePicker(() => Math.max(picker.initialAt, Date.now() + MIN_DELAY));
  const { now, scale, earliest, value, panel, setPanel, rootRef, focusLine } = time;
  const [choice, setChoice] = useState<LastChoice | null>(null);
  const [repeat, setRepeat] = useState(() => (picker.mode === "reschedule" ? (picker.item.repeatMs ?? 0) : picker.initialRepeatMs));
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const limit = useLimitReset(projectName, agent, now, terminalId);
  useOverlay();

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const place = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(MAX_WIDTH, r.width, window.innerWidth - 16);
      setStyle({
        position: "fixed",
        width,
        left: r.right - width,
        bottom: window.innerHeight - r.top + GAP,
        maxHeight: Math.max(160, r.top - GAP - 8),
      });
    };
    place();
    const ro = new ResizeObserver(place);
    if (anchor) ro.observe(anchor);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchorRef]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return;
      onClose(false);
    };
    // Captured, so Escape closes the picker wherever focus is; the typed-time
    // field takes its own Escape first, to leave the field.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (document.activeElement as HTMLElement | null)?.id === TIME_FIELD_ID) return;
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [onClose, rootRef]);

  const placed = style !== null;
  useEffect(() => {
    if (placed && panel === "line") focusLine();
  }, [placed, panel]);

  const marks = useMemo(() => dayMarks(now, scale), [now, scale]);
  const flags = useMemo(() => {
    const { evening, morning } = dayFlags(marks, now);
    const list: (TimelineFlag & { kind: ScheduledPromptKind })[] = [];
    if (evening) list.push({ ...evening, kind: "time" });
    if (limit && limit.at <= scale.end && limit.at > earliest) {
      list.push({
        key: "limit",
        t: limit.at,
        label: `Limit resets ${clockLabel(limit.resetsAt)}`,
        icon: <Gauge {...ICON} />,
        title: `${limit.agent}'s ${limit.window} limit is ${Math.round(limit.usedPercent)}% used`,
        kind: "limit",
      });
    }
    list.push({ ...morning, kind: "time" });
    return list.filter((f) => f.t > earliest);
  }, [marks, limit, scale, now, earliest]);

  const laterLimit = limit && limit.at > scale.end ? limit : null;

  const move = (at: number, next: LastChoice | null) => {
    time.settle(at);
    setChoice(next);
  };

  const limitAt = limit && limit.at > earliest ? limit.at : null;
  const typed = useTypedTime(limitAt, (words) => {
    if (words.kind === "limit") return pick(words.at, "limit", null, 0);
    move(words.at, words.choice);
    if (words.at > scale.end) setPanel("date");
  });
  const due = typed.seen ?? value;
  const ready = time.isReady(typed);

  const slug = peerSlugOf(projectName);
  const { state: machines, loaded } = usePeerState();
  const awake = useStayAwake({
    at: due,
    repeats: repeat > 0,
    peer: slug && loaded ? peerAlias(machines.peers, slug) : null,
    now,
  });

  const pick = (at: number, kind: ScheduledPromptKind, next: LastChoice | null, repeatMs: number) => {
    awake.scheduled(at);
    onPick(at, kind, next, repeatMs);
  };

  const pickFlag = (flag: TimelineFlag) => {
    const kind = flags.find((f) => f.key === flag.key)?.kind ?? "time";
    pick(flag.t, kind, kind === "limit" ? null : clockChoice(flag.t), kind === "time" ? repeat : 0);
  };

  // A time picked on the line or the calendar, in place of any words typed.
  const choose = (at: number, next: LastChoice | null) => {
    typed.close();
    move(at, next);
  };

  const fromLine = (at: number) =>
    choose(at, at <= scale.nearEnd ? { kind: "delay", ms: at - scale.start } : clockChoice(at));

  const nudge = (dir: 1 | -1) => {
    const at = Math.max(earliest, value + dir * NUDGE);
    choose(at <= scale.nearEnd ? snapTime(scale, at) : at, at <= scale.nearEnd ? { kind: "delay", ms: at - now } : clockChoice(at));
  };

  const commit = () => {
    const words = typed.take();
    if (words === false) return time.focusField();
    if (words?.kind === "limit") return pick(words.at, "limit", null, 0);
    if (words) move(words.at, words.choice);
    if (words ? words.at < earliest : !ready) return;
    pick(words?.at ?? value, "time", words ? words.choice : choice, repeat);
  };

  if (!style) return null;
  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Send later"
      style={style}
      className="menu-pop z-[80] flex flex-col gap-3 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] px-3.5 pb-3 pt-3 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.55)]"
    >
      {picker.mode === "reschedule" && (
        <div className="truncate text-[11px] text-[var(--text-muted)]">
          New time for “{promptPreview(picker.item.text, 70)}”
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <SendLaterReadback at={time.shown} now={now} typed={typed} offersReset={limitAt !== null} onDone={focusLine} />
        <span className="pt-1 text-[10.5px] leading-snug text-[var(--text-muted)]">
          {panel === "line" ? "Click a flag to schedule, or drag the dot" : "Any day and time"}
        </span>
      </div>

      {panel === "line" ? (
        <SendLaterTimeline
          scale={scale}
          value={Math.min(value, scale.end)}
          lastUsedAt={picker.lastUsedAt}
          flags={flags}
          onChange={fromLine}
          onPreview={time.setPreview}
          onPickFlag={pickFlag}
          onCommit={commit}
        />
      ) : (
        <SendLaterDatePanel
          value={value}
          onChange={(at) => choose(at, clockChoice(at))}
          onBack={() => {
            setPanel("line");
            if (value > scale.end) move(snapTime(scale, scale.end), clockChoice(scale.end));
          }}
          onCommit={commit}
        />
      )}

      <div role="radiogroup" aria-label="Repeat" className="flex flex-wrap items-center gap-1.5">
        <span className="mr-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
          <Repeat2 size={12} strokeWidth={1.75} />
          Repeat
        </span>
        {REPEAT_CHOICES.map((c) => (
          <button
            key={c.ms}
            type="button"
            role="radio"
            aria-checked={repeat === c.ms}
            onClick={() => setRepeat(c.ms)}
            className={`${CHOICE_CHIP} ${repeat === c.ms ? CHOICE_CHIP_ON : CHOICE_CHIP_OFF}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <SendLaterAwakeLine {...awake} />

      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-2.5">
        {panel === "line" && (
          <>
            <FooterButton onClick={() => nudge(-1)} disabled={value - NUDGE < earliest}>
              − 30m
            </FooterButton>
            <FooterButton onClick={() => nudge(1)}>+ 30m</FooterButton>
            <FooterButton onClick={() => setPanel("date")}>
              <CalendarClock size={12} strokeWidth={1.75} />
              Another day or time…
            </FooterButton>
          </>
        )}
        {laterLimit && (
          <FooterButton onClick={() => pick(laterLimit.at, "limit", null, 0)} title={`${laterLimit.agent}'s ${laterLimit.window} limit is ${Math.round(laterLimit.usedPercent)}% used`}>
            <Gauge size={12} strokeWidth={1.75} />
            Limit resets {shortWhenLabel(laterLimit.resetsAt, now)}
          </FooterButton>
        )}
        <div className="min-w-0 flex-1" />
        <button
          type="button"
          onClick={commit}
          disabled={typed.unreadable || !ready}
          className={`${COMMIT_BUTTON} max-w-full`}
        >
          <span className="min-w-0 truncate">
            {typed.unreadable
              ? "Fix the time first"
              : ready
                ? withRepeat(scheduleButtonLabel(due, now), repeat)
                : `Pick a time at least ${MIN_DELAY / MINUTE} min ahead`}
          </span>
          {ready && !typed.unreadable && <span className="text-[11px] opacity-70">{enterHint()}</span>}
        </button>
      </div>
    </div>,
    document.body,
  );
}
