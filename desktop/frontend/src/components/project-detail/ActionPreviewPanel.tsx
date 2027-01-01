import { useEffect, useState } from "react";
import { actionButtonStyle } from "../../actionColors";
import { useButtonMenu } from "../../hooks/useButtonMenu";
import { ChevronDownIcon } from "../icons";
import { EmojiLabel } from "../EmojiLabel";
import type { RunMode } from "./actionInference";
import {
  MockActionPlaceholder,
  RunModeDemo,
  type DemoState,
  type FrameHighlight,
} from "./ActionDemo";
import { ActionSentence } from "./ActionSentence";
import { SHAPE_PREVIEW_BUTTON_CLASS, type Shape } from "./actionShape";
import { QuestionsDemo } from "./ActionQuestionsDemo";
import { initialAnswers, resolveCommand, type InputDraft } from "./actionInputs";

export type PreviewHint =
  | "shape"
  | "placement"
  | "runMode"
  | "confirm"
  | "questions";

const PREVIEW_RING =
  "0 0 0 3px color-mix(in srgb, var(--accent-cyan) 35%, transparent)";

export interface PreviewOption {
  id: string;
  label: string;
  cmd: string;
}

// What the menu will hold: an option without a command isn't saved.
export function shownOptions(options: PreviewOption[]): PreviewOption[] {
  return options.filter((option) => option.cmd.trim());
}

export interface ActionPreviewProps {
  name: string;
  emoji: string;
  color: string;
  shape: Shape;
  options: PreviewOption[];
  runMode: RunMode;
  reuse: boolean;
  confirm: boolean;
  cmd: string;
  display: "header" | "footer";
  hoveredHint: PreviewHint | null;
  // Questions asked before the run; the demo asks them for real so the answers
  // can be seen landing in the command.
  inputs?: InputDraft[];
  // Name of the AI agent a saved prompt is handed to, or null when none is set.
  promptFor?: string | null;
  // The button whose menu it is an option in.
  menuName?: string | null;
}

export function ActionPreviewPanel({
  name,
  emoji,
  color,
  shape,
  options,
  runMode,
  reuse,
  confirm,
  cmd,
  display,
  hoveredHint,
  inputs = [],
  promptFor = null,
  menuName,
  overForm = false,
}: ActionPreviewProps & {
  // Laid over the form, down to the preview bar, in a window too narrow for
  // the panel to sit beside it.
  overForm?: boolean;
}) {
  const trimmedName = name.trim();
  const hasName = trimmedName.length > 0;
  const shownLabel = <EmojiLabel emoji={emoji} label={trimmedName} />;
  const colorStyle = actionButtonStyle(color);
  const { open: menuOpen, setOpen: setMenuOpen, menuRef, buttonRef } = useButtonMenu();
  const [running, setRunning] = useState<DemoState>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const [demoFinished, setDemoFinished] = useState(false);
  // Only what the user picked in the demo dialog. Layering it over the current
  // defaults keeps a pick alive while the form is edited, without an effect
  // that would reset it on every keystroke.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const answers = { ...initialAnswers(inputs), ...picked };
  const hasQuestions = inputs.length > 0;
  const resolvedCmd = resolveCommand(cmd, inputs, answers);
  const visibleOptions = shownOptions(options);
  const canRun = shape !== "dropdown" && cmd.trim().length > 0;

  useEffect(() => {
    setRunning(canRun ? runMode : null);
  }, [runMode, canRun]);

  useEffect(() => {
    setDemoFinished(false);
  }, [running, replayNonce]);

  // Clicking the preview button always (re)runs the demo: bumping the nonce
  // remounts RunModeDemo even when the demo state itself is unchanged.
  const triggerRun = () => {
    if (!canRun) return;
    setDemoFinished(false);
    setReplayNonce((n) => n + 1);
    setRunning(hasQuestions ? "questions" : confirm ? "confirm" : runMode);
  };

  const handleConfirm = () => setRunning(runMode);
  const handleCancel = () => setRunning(null);
  const handleAnswered = () => setRunning(confirm ? "confirm" : runMode);

  const shownRunning: DemoState =
    hoveredHint === "questions" && hasQuestions
      ? "questions"
      : hoveredHint === "confirm" && confirm
        ? "confirm"
        : running;
  const frameHighlight: FrameHighlight =
    hoveredHint === "placement"
      ? display
      : hoveredHint === "runMode"
        ? "content"
        : null;

  const dropdown = menuOpen && (
    <div className="absolute right-0 top-full z-10 mt-2 w-56 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] py-1.5 shadow-2xl">
      {visibleOptions.length === 0 ? (
        <div className="px-4 py-2 text-[12px] italic text-[var(--text-muted)]">
          Add menu options to fill this menu.
        </div>
      ) : (
        visibleOptions.map((option, index) => (
          <div
            key={option.id}
            className="flex items-center gap-2.5 px-4 py-2 text-[12px] text-[var(--text-secondary)]"
          >
            <span className="flex-1 truncate">
              {option.label.trim() || `Option ${index + 1}`}
            </span>
          </div>
        ))
      )}
    </div>
  );

  return (
    <aside
      className={`flex bg-[var(--bg-secondary)] px-6 py-6 ${
        overForm
          ? "absolute inset-x-0 bottom-12 top-0 z-40 overflow-y-auto"
          : "relative w-[300px] shrink-0 overflow-hidden border-l border-[var(--border)]"
      }`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(color-mix(in srgb, var(--text-muted) 22%, transparent) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
          maskImage:
            "radial-gradient(ellipse 90% 70% at 50% 45%, black 25%, transparent 78%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 90% 70% at 50% 45%, black 25%, transparent 78%)",
        }}
      />
      <div className={`relative flex flex-1 flex-col ${overForm ? "min-h-fit" : "min-h-0"}`}>
        <div className="mb-4 text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
          Preview
        </div>

        <div className="flex flex-1 flex-col items-center justify-center">
          {!hasName ? (
            <div className="flex w-full flex-col items-center gap-3">
              <MockActionPlaceholder
                display={display}
                highlight={frameHighlight}
              />
              <span className="text-[11px] text-[var(--text-muted)]">
                Your action appears here.
              </span>
            </div>
          ) : (
            <div className="flex w-full flex-col items-center gap-4">
              <div
                className="rounded-lg transition-shadow duration-150"
                style={
                  hoveredHint === "shape"
                    ? { boxShadow: PREVIEW_RING }
                    : undefined
                }
              >
                {shape === "button" ? (
                  <button
                    type="button"
                    onClick={triggerRun}
                    style={colorStyle}
                    className={`inline-flex whitespace-nowrap rounded-lg border bg-[var(--action-tint,var(--bg-primary))] px-3.5 py-1.5 text-xs font-medium transition hover:bg-[var(--action-tint-strong,var(--bg-hover))] active:scale-[0.96] ${SHAPE_PREVIEW_BUTTON_CLASS}`}
                  >
                    {shownLabel}
                  </button>
                ) : shape === "split" ? (
                  <div ref={menuRef} className="relative">
                    <span
                      style={colorStyle}
                      className={`inline-flex items-stretch rounded-lg border bg-[var(--action-tint,var(--bg-primary))] text-xs font-medium ${SHAPE_PREVIEW_BUTTON_CLASS}`}
                    >
                      <button
                        type="button"
                        onClick={triggerRun}
                        className="whitespace-nowrap rounded-l-lg px-3.5 py-1.5 transition hover:bg-[var(--action-tint-strong,var(--bg-hover))] active:scale-[0.96]"
                      >
                        {shownLabel}
                      </button>
                      <button
                        ref={buttonRef}
                        type="button"
                        onClick={() => setMenuOpen((v) => !v)}
                        className={`flex items-center rounded-r-lg border-l border-[var(--action-border,var(--border))] px-1.5 transition-colors hover:bg-[var(--action-tint-strong,var(--bg-hover))] ${menuOpen ? "bg-[var(--action-tint-strong,var(--bg-hover))]" : ""}`}
                      >
                        <ChevronDownIcon />
                      </button>
                    </span>
                    {dropdown}
                  </div>
                ) : (
                  <div ref={menuRef} className="relative">
                    <button
                      ref={buttonRef}
                      type="button"
                      onClick={() => setMenuOpen((v) => !v)}
                      style={colorStyle}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--action-tint-strong,var(--bg-hover))] ${SHAPE_PREVIEW_BUTTON_CLASS} ${menuOpen ? "bg-[var(--action-tint-strong,var(--bg-hover))]" : "bg-[var(--action-tint,var(--bg-primary))]"}`}
                    >
                      {shownLabel}
                      <ChevronDownIcon />
                    </button>
                    {dropdown}
                  </div>
                )}
              </div>

              {canRun && (
                <>
                  <RunModeDemo
                    key={`${running ?? "idle"}-${replayNonce}`}
                    running={shownRunning}
                    cmd={resolvedCmd}
                    label={shownLabel}
                    display={display}
                    highlight={frameHighlight}
                    questions={
                      hasQuestions ? (
                        <QuestionsDemo
                          label={shownLabel}
                          inputs={inputs}
                          answers={answers}
                          submitLabel={confirm ? "Next" : "Run"}
                          onAnswer={(key, value) =>
                            setPicked((prev) => ({ ...prev, [key]: value }))
                          }
                          onCancel={handleCancel}
                          onSubmit={handleAnswered}
                        />
                      ) : null
                    }
                    onTrigger={triggerRun}
                    onConfirm={handleConfirm}
                    onCancel={handleCancel}
                    onFinished={() => setDemoFinished(true)}
                  />
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {demoFinished
                      ? "Click the button to run it again."
                      : "Click the button to try it."}
                  </span>
                </>
              )}

              <div className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3.5 py-3 shadow-sm">
                <div className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  What this does
                </div>
                <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  <ActionSentence
                    shape={shape}
                    label={shownLabel}
                    display={display}
                    runMode={runMode}
                    reuse={reuse}
                    confirm={confirm}
                    cmd={resolvedCmd}
                    optionCount={visibleOptions.length}
                    questionCount={inputs.length}
                    promptFor={promptFor}
                    menuName={menuName}
                  />
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
