import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, Loader2, Minus, Plus, Settings2, Sparkles } from "lucide-react";
import { useAutoGrowTextarea } from "../hooks/useAutoGrowTextarea";
import { useAnchoredPanel } from "../hooks/useAnchoredPanel";
import { useOverlay } from "../store/overlay";
import { DICTATION_AVAILABLE, useVoiceDictation } from "../hooks/useVoiceDictation";
import { composerActionIcon, type ComposerAction } from "../store/composerActions";
import { MAX_VARIANTS } from "../composerVariants";
import type { RefineSelection } from "../hooks/useRefineSelection";
import type { ComposerToolPresentation } from "../composerTools";
import { MicIcon, StopIcon } from "./icons";
import { VoiceToTextInstallModal } from "./VoiceToTextInstallModal";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { Tooltip } from "./ui/Tooltip";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { useDictationHost } from "../hooks/useDictationHost";
import { DictationSpinner } from "./dictation/DictationSpinner";
import { DictationStrip } from "./dictation/DictationStrip";

// Count key for the free-form "Ask AI to rewrite" field, which has no action id.
const CUSTOM_KEY = "__custom__";

const PANEL_WIDTH = 352;

export interface ComposerActionsButtonProps {
  // Enabled actions, in order. May be empty — the popover then offers setup.
  enabledActions: ComposerAction[];
  busy: boolean;
  // When given, the trigger offers to stop the in-flight rewrite on hover
  // instead of sitting inert behind the spinner.
  onStop?: () => void;
  // False when the input is empty, so actions show as unavailable.
  canRun: boolean;
  // The AI CLI/model the transforms run with, surfaced in tooltips.
  cliLabel: string;
  // Runs the action, asking for `count` rewrites: 1 applies straight to the
  // composer, more than one opens the variant picker.
  onRun: (action: ComposerAction, count: number) => void;
  onManage: () => void;
  // The words selected in the field, which the actions then work on alone.
  selection?: RefineSelection;
  // Which edge the popover aligns to. Defaults to "right" (the button sits on the
  // right of its footer); "left" is used when the button is on the left so the
  // menu opens inward instead of off the left edge.
  align?: "left" | "right";
}

export function ComposerActionsButton({
  enabledActions,
  busy,
  onStop,
  canRun,
  cliLabel,
  onRun,
  onManage,
  selection,
  align = "right",
  variant = "button",
  onOpenChange,
}: ComposerActionsButtonProps & ComposerToolPresentation) {
  const [open, setOpen] = useState(false);
  // A one-off instruction typed into the popover, run immediately as a transient
  // action without being saved to the shared action list.
  const [custom, setCustom] = useState("");
  // How many rewrites each action should produce, keyed by action id (and
  // CUSTOM_KEY for the free-form field). Defaults to 1 when absent.
  const [counts, setCounts] = useState<Record<string, number>>({});
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const {
    toggle: toggleDictation,
    active: dictating,
    installOpen,
    setInstallOpen,
    startAfterInstall,
  } = useVoiceDictation();
  // The instruction field records in place: its own controls make way for the
  // recorder while the words go into it, whatever had focus when the mic was
  // pressed.
  const fieldRef = useRef<HTMLDivElement>(null);
  const fieldDictation = useDictationHost(fieldRef);
  const fieldRecording = fieldDictation !== null && fieldDictation !== "error";
  const dictateIntoField = () => void toggleDictation(inputRef.current);
  const micLabel =
    fieldDictation === "recording"
      ? "Stop and insert"
      : fieldDictation === "transcribing"
        ? "Transcribing…"
        : dictating
          ? "Stop dictation"
          : "Dictate";
  // Portaled and fixed-positioned: the composer's rounded footer and any
  // scrolling host (e.g. a modal body) would otherwise clip the panel. It opens
  // above the trigger where there's room and flips below when there isn't.
  // Outside-click dismissal skips [data-modal-overlay], so dismissing the
  // install modal this popover hosts doesn't also close the popover.
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open,
    // A click elsewhere mid-take must not take the field the words are going
    // into away with the popover; the recorder's own buttons end the take.
    onClose: () => {
      if (!fieldRecording) setOpen(false);
    },
    width: PANEL_WIDTH,
    side: "above",
    align,
    flip: true,
  });
  const [stopHover, setStopHover] = useState(false);

  // Ahead of the menu's field taking the focus, and with it the selection.
  const { hold, release, words = 0 } = selection ?? {};
  useEffect(() => {
    if (!open) return;
    hold?.();
    return release;
  }, [open, hold, release]);

  useOverlay(open);
  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  const countFor = (id: string) => counts[id] ?? 1;
  const setCount = (id: string, n: number) =>
    setCounts((c) => ({ ...c, [id]: Math.max(1, Math.min(MAX_VARIANTS, n)) }));

  // Escape closes the popover first; captured so it doesn't also bubble to the
  // composer's Escape handler (which would refocus the terminal underneath).
  // Stand down while the install modal is up: it owns Escape (its own bubble-phase
  // handler), and swallowing here would leave the first Escape closing only the
  // hidden popover.
  useEffect(() => {
    if (!open || installOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, installOpen]);

  // The menu is drawn a render after it opens the first time, once it has a
  // place to go.
  const drawn = open && style !== null;

  // Focus the instruction field once the menu is up so it's type-ready; clear
  // the draft on close so reopening starts fresh.
  useEffect(() => {
    if (drawn) inputRef.current?.focus();
  }, [drawn]);
  useEffect(() => {
    if (!open) setCustom("");
  }, [open]);

  const run = (action: ComposerAction, count: number) => {
    setOpen(false);
    onRun(action, count);
  };

  const runCustom = () => {
    const instruction = custom.trim();
    if (!instruction || !canRun || busy) return;
    run(
      { id: "custom", icon: "sparkles", label: instruction, instruction, enabled: true },
      countFor(CUSTOM_KEY),
    );
  };

  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    // Keep typing from reaching the composer's global shortcut handlers.
    e.stopPropagation();
    // Enter submits; Shift+Enter drops a newline into the multiline field.
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      runCustom();
    }
  };

  // Grow the field with its content from a single row up to a cap, then scroll.
  useAutoGrowTextarea(inputRef, custom, 160);

  const manage = () => {
    setOpen(false);
    onManage();
  };

  // Keep clicks from pulling focus off the composer editor; the caret stays put.
  const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

  const canRunCustom = custom.trim().length > 0 && canRun && !busy;

  const canStop = busy && !!onStop;
  const showStop = canStop && stopHover;

  return (
    <div ref={triggerRef} className={variant === "row" ? "min-w-0 flex-1" : undefined}>
      {variant === "row" ? (
        <ContextMenuItem
          label={canStop ? "Stop refining" : "Refine with AI"}
          icon={
            canStop ? (
              <StopIcon />
            ) : busy ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Sparkles size={13} strokeWidth={1.75} />
            )
          }
          expanded={open}
          onMouseDown={keepEditorFocus}
          onClick={() => (canStop ? onStop?.() : setOpen((v) => !v))}
          disabled={busy && !canStop}
        />
      ) : (
      <Tooltip
        content={showStop ? "Stop" : busy ? "Refining…" : "Refine with AI"}
        delay={COMPOSER_TOOLTIP_DELAY_MS}
      >
        <button
          type="button"
          onMouseDown={keepEditorFocus}
          onClick={() => (showStop ? onStop?.() : setOpen((v) => !v))}
          disabled={busy && !canStop}
          onMouseEnter={() => setStopHover(true)}
          onMouseLeave={() => setStopHover(false)}
          onFocus={() => setStopHover(true)}
          onBlur={() => setStopHover(false)}
          aria-label={showStop ? "Stop rewrite" : "AI actions"}
          aria-expanded={open}
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors disabled:opacity-50 ${
            open
              ? "bg-[var(--composer-hover-bg)] text-[var(--composer-fg)]"
              : "text-[var(--composer-fg-muted)] hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)]"
          }`}
        >
          {showStop ? (
            <StopIcon />
          ) : busy ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Sparkles size={15} strokeWidth={1.75} />
          )}
        </button>
      </Tooltip>
      )}

      {drawn &&
        createPortal(
          <div
            ref={panelRef}
            style={style}
            className="z-[80] flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
          >
            {words > 0 && (
              <div className="shrink-0 border-b border-[var(--border)] px-3.5 pb-2 pt-[9px] text-[11.5px] text-[var(--text-primary)]">
                {words === 1 ? "Only the selected word" : `Only the ${words} selected words`}
              </div>
            )}
            {enabledActions.length === 0 ? (
              <div className="px-3.5 py-3 text-center">
                <p className="text-[12px] text-[var(--text-muted)]">No actions enabled yet.</p>
              </div>
            ) : (
              <ul className="max-h-64 min-h-0 overflow-y-auto py-1.5">
                {enabledActions.map((action) => {
                  const Icon = composerActionIcon(action.icon);
                  const count = countFor(action.id);
                  return (
                    <li key={action.id} className="group relative">
                      <button
                        type="button"
                        onMouseDown={keepEditorFocus}
                        onClick={() => run(action, count)}
                        disabled={!canRun}
                        title={
                          canRun
                            ? `${action.label} · ${count === 1 ? "1 result" : `${count} results`} with ${cliLabel}`
                            : "Type something first"
                        }
                        className={`flex w-full items-center gap-2.5 py-2 pl-3.5 pr-[92px] text-left text-[12.5px] text-[var(--text-secondary)] transition-colors disabled:opacity-40 ${
                          canRun ? "group-hover:bg-[var(--bg-hover)] group-hover:text-[var(--text-primary)]" : ""
                        }`}
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--text-muted)]">
                          <Icon size={14} strokeWidth={1.75} />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{action.label || "Untitled action"}</span>
                      </button>
                      <CountStepper
                        value={count}
                        onChange={(n) => setCount(action.id, n)}
                        onMouseDown={keepEditorFocus}
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 transition-opacity ${
                          count > 1
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                        }`}
                      />
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="shrink-0 border-t border-[var(--border)] p-2">
              <div
                ref={fieldRef}
                data-dictation-scope
                data-dictation-host
                className="group flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]/50 px-2 py-1.5 transition-colors focus-within:border-[var(--accent-cyan)]/40 focus-within:bg-[var(--bg-secondary)]"
              >
                {DICTATION_AVAILABLE && fieldDictation !== "error" && (
                  <button
                    type="button"
                    onMouseDown={keepEditorFocus}
                    onClick={dictateIntoField}
                    title={micLabel}
                    aria-label={micLabel}
                    aria-pressed={dictating}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors [&>svg]:h-3.5 [&>svg]:w-3.5 ${
                      fieldRecording
                        ? "bg-[var(--accent-red)] text-[var(--bg-primary)] hover:brightness-110"
                        : dictating
                          ? "bg-[var(--accent-red)]/12 text-[var(--accent-red)]"
                          : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {fieldDictation === "transcribing" ? (
                      <DictationSpinner />
                    ) : fieldRecording ? (
                      <StopIcon />
                    ) : (
                      <MicIcon size={14} />
                    )}
                  </button>
                )}
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  onKeyDown={onInputKeyDown}
                  placeholder="Ask AI to rewrite…"
                  aria-label="Custom instruction"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className={`block min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-1 text-[12.5px] leading-relaxed text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] ${
                    fieldDictation === "error" ? "hidden" : ""
                  }`}
                />
                {fieldDictation ? (
                  <div
                    className={`dictation-tone-app flex min-w-0 ${fieldDictation === "error" ? "flex-1" : "w-[150px] shrink-0"}`}
                  >
                    <DictationStrip />
                  </div>
                ) : (
                  <>
                <div className="relative h-6 w-[69px] shrink-0">
                  <CountStepper
                    value={countFor(CUSTOM_KEY)}
                    onChange={(n) => setCount(CUSTOM_KEY, n)}
                    onMouseDown={keepEditorFocus}
                    className={`absolute right-0 top-1/2 -translate-y-1/2 ${
                      countFor(CUSTOM_KEY) > 1
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100"
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onMouseDown={keepEditorFocus}
                  onClick={runCustom}
                  disabled={!canRunCustom}
                  title={canRun ? "Run instruction" : "Type something first"}
                  aria-label="Run instruction"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all ${
                    canRunCustom
                      ? "bg-[var(--accent-cyan)] text-[var(--bg-primary)] hover:brightness-110 active:scale-95"
                      : "bg-[var(--bg-hover)] text-[var(--text-muted)]"
                  }`}
                >
                  <ArrowUp size={14} strokeWidth={2.5} />
                </button>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onMouseDown={keepEditorFocus}
              onClick={manage}
              className="flex w-full shrink-0 items-center gap-2.5 border-t border-[var(--border)] px-3.5 py-2.5 text-left text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Settings2 size={14} strokeWidth={1.75} />
              Manage actions
            </button>
          </div>,
          document.body,
        )}

      <VoiceToTextInstallModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        onInstalled={() => void startAfterInstall()}
      />
    </div>
  );
}

interface CountStepperProps {
  value: number;
  onChange: (n: number) => void;
  onMouseDown: (e: MouseEvent) => void;
  className?: string;
}

// Minimal, borderless −/N/+ control choosing how many rewrites an action
// returns. The count glows in the accent once it's above the default of 1, so a
// multi-result choice reads at a glance. Mouse-down is intercepted so adjusting
// the count never pulls focus off the composer.
function CountStepper({ value, onChange, onMouseDown, className = "" }: CountStepperProps) {
  return (
    <div onMouseDown={onMouseDown} className={`flex shrink-0 items-center gap-0.5 ${className}`}>
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={value <= 1}
        aria-label="Fewer results"
        className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-25 disabled:hover:bg-transparent"
      >
        <Minus size={13} strokeWidth={2} />
      </button>
      <span
        className={`min-w-[1.05rem] text-center text-[12px] font-semibold tabular-nums transition-colors ${
          value > 1 ? "text-[var(--accent-cyan)]" : "text-[var(--text-muted)]"
        }`}
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={value >= MAX_VARIANTS}
        aria-label="More results"
        className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-25 disabled:hover:bg-transparent"
      >
        <Plus size={13} strokeWidth={2} />
      </button>
    </div>
  );
}
