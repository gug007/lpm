import { ChevronDown, RotateCw, X } from "lucide-react";
import { useLiveToasts } from "./liveToasts";
import { ToastCopyButton } from "./ToastCopyButton";
import { ToastIcon } from "./ToastIcon";
import { ToastProgressBar } from "./ToastProgressBar";
import { errorCopyText, plainText } from "./toastText";
import type { ToastAction, ToastId, ToastModel } from "./types";

interface ToastCardProps {
  id: ToastId;
  onToggleDetails: () => void;
  onClose: () => void;
}

const LONGEST_INLINE_LABEL = 18;

/** A lone action sits beside the title; anything richer, or a label that would
 * squeeze the text beside it, gets a row of buttons. */
function inlineAction(model: ToastModel): ToastAction | undefined {
  const plain = !model.cancel && !model.retry && !model.details && !model.quote && !model.content && !model.fold;
  const [action, ...more] = model.actions;
  if (!action || more.length > 0 || !plain || model.actionBelow || model.kind === "error") return undefined;
  return model.description && action.label.length > LONGEST_INLINE_LABEL ? undefined : action;
}

const errorText = (model: ToastModel) =>
  model.copy ??
  errorCopyText(
    plainText(model.title),
    [model.reason ?? plainText(model.description), model.quote].filter(Boolean).join("\n"),
    model.details,
  );

export function ToastCard({ id, onToggleDetails, onClose }: ToastCardProps) {
  const model = useLiveToasts((s) => s.toasts.find((t) => t.id === id));
  if (!model) return null;

  const run = (action: ToastAction) => {
    if (!action.staysOpen) onClose();
    action.onClick();
  };
  const { retry, cancel, detailsOpen, fold } = model;
  const inline = inlineAction(model);
  const buttons = inline ? [] : model.actions;
  const copies = model.kind === "error" && model.copy !== null;
  const hasFooter = buttons.length > 0 || cancel || retry || copies;
  const timed = Number.isFinite(model.duration) && model.kind !== "loading" && !model.hideCountdown;

  return (
    <div className="toast-card" data-kind={model.kind} role={model.kind === "error" ? "alert" : "status"}>
      <div className="toast-head">
        <ToastIcon kind={model.kind} icon={model.icon} />
        <div className="toast-text">
          <div className="toast-title-row">
            <span className="toast-title">{model.title}</span>
            {model.tag && <span className="toast-tag">{model.tag}</span>}
            {model.count > 1 && <span className="toast-count">×{model.count}</span>}
          </div>
          {model.description && <div className="toast-description">{model.description}</div>}
        </div>
        {inline && (
          <button type="button" className="toast-button toast-button-inline" onClick={() => run(inline)}>
            {inline.label}
          </button>
        )}
        {fold && (
          <button
            type="button"
            className="toast-button toast-button-inline"
            aria-expanded={!!detailsOpen}
            onClick={onToggleDetails}
          >
            {detailsOpen ? "Hide" : fold.label}
          </button>
        )}
        <button type="button" className="toast-close" aria-label="Dismiss" onClick={onClose}>
          <X size={14} aria-hidden />
        </button>
      </div>

      {model.quote && <blockquote className="toast-quote">{model.quote}</blockquote>}
      {fold && detailsOpen && fold.content}
      {model.content && <div className="toast-content">{model.content}</div>}
      {model.progress && <ToastProgressBar progress={model.progress} />}
      {model.details && detailsOpen && <pre className="toast-details">{model.details}</pre>}

      {hasFooter && (
        <div className="toast-footer">
          {retry && (
            <button type="button" className="toast-button toast-button-solid" onClick={() => run({ label: "Retry", onClick: retry })}>
              <RotateCw size={13} aria-hidden />
              Retry
            </button>
          )}
          {buttons.map((action, i) => (
            <button
              key={action.label}
              type="button"
              className={`toast-button${i === 0 && !retry ? " toast-button-solid" : ""}`}
              onClick={() => run(action)}
            >
              {action.label}
            </button>
          ))}
          {cancel && (
            <button type="button" className="toast-button toast-button-quiet" onClick={() => run(cancel)}>
              {cancel.label}
            </button>
          )}
          {copies && <ToastCopyButton text={errorText(model)} />}
          {model.details && (
            <button
              type="button"
              className="toast-button toast-button-quiet toast-details-toggle"
              aria-expanded={detailsOpen}
              onClick={onToggleDetails}
            >
              {detailsOpen ? "Hide details" : "Details"}
              <ChevronDown size={13} aria-hidden data-open={detailsOpen || undefined} />
            </button>
          )}
        </div>
      )}

      {timed && (
        <span
          key={`${model.shownAt}-${model.count}`}
          className="toast-countdown"
          style={{ animationDuration: `${model.duration}ms` }}
          aria-hidden
        />
      )}
    </div>
  );
}
