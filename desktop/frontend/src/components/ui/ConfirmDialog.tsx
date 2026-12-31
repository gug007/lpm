import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useFreshEnter } from "../../hooks/useFreshEnter";
import { isImeComposing } from "../../imeComposing";
import { Modal } from "./Modal";

export type ConfirmVariant = "default" | "destructive";

interface ConfirmDialogProps {
  open: boolean;
  title?: string;
  body: ReactNode;
  cancelLabel?: string;
  confirmLabel?: string;
  variant?: ConfirmVariant;
  disabled?: boolean;
  // Holds back the confirm action alone, leaving the secondary one usable.
  confirmDisabled?: boolean;
  // A single string requires one typed confirmation; an array requires a
  // separate input matching each entry (e.g. one per project in a batch).
  confirmText?: string | string[];
  // For a plain word rather than a name, which has to match exactly.
  confirmIgnoresCase?: boolean;
  // Raise above a taller host modal (default sits above the standard z-50).
  zIndexClassName?: string;
  // Room for longer button labels than the default width fits on one line.
  widthClassName?: string;
  // A milder alternative to the confirm action, offered beside it; never gated
  // by the typed confirmation.
  secondaryLabel?: string;
  // "destructive" when it's the one that loses something.
  secondaryVariant?: ConfirmVariant;
  onSecondary?: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  body,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  variant = "default",
  disabled = false,
  confirmDisabled = false,
  confirmText,
  confirmIgnoresCase = false,
  zIndexClassName = "z-[60]",
  widthClassName,
  secondaryLabel,
  secondaryVariant = "default",
  onSecondary,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const required =
    confirmText == null ? [] : Array.isArray(confirmText) ? confirmText : [confirmText];
  const [typed, setTyped] = useState<string[]>([]);
  useEffect(() => setTyped(required.map(() => "")), [open, required.length]);

  const mustType = required.length > 0;
  const asTyped = (text: string) => (confirmIgnoresCase ? text.toLowerCase() : text);
  const typedOk =
    !mustType || required.every((t, i) => asTyped((typed[i] ?? "").trim()) === asTyped(t));
  const confirmBlocked = disabled || confirmDisabled || !typedOk;
  // Return presses the button that stands out, unless something is lost by it.
  const loses = variant === "destructive" || (!!secondaryLabel && secondaryVariant === "destructive");
  const enterConfirms = !loses && !mustType && !confirmBlocked;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  // One that had to wait takes the keyboard over from Cancel once it can be pressed.
  useLayoutEffect(() => {
    if (enterConfirms && document.activeElement === cancelRef.current) confirmRef.current?.focus();
  }, [enterConfirms]);
  const freshEnter = useFreshEnter();
  const enterMark = enterConfirms
    ? "after:ml-2 after:opacity-0 after:content-['↵'] focus:after:opacity-60"
    : "";
  const confirmClass =
    variant === "destructive"
      ? "rounded-lg bg-[var(--accent-red)] px-4 py-2 text-sm font-medium text-white transition-all hover:opacity-85 disabled:opacity-40"
      : "rounded-lg bg-[var(--text-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-40";

  const width = widthClassName ?? (title ? (secondaryLabel ? "w-[400px]" : "w-80") : "w-72");
  const padding = title ? "p-6" : "p-5";

  return (
    <Modal
      open={open}
      onClose={onCancel}
      zIndexClassName={zIndexClassName}
      contentClassName={`${width} rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] ${padding} shadow-xl`}
    >
      {title && (
        <h3 className="break-words text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      )}
      <div
        className={`${title ? "mt-2" : ""} select-text text-sm text-[var(--text-secondary)]`}
      >
        {body}
      </div>
      {required.map((req, i) => (
        <div className="mt-4" key={`${req}-${i}`}>
          <label className="block text-[11px] text-[var(--text-muted)]">
            Type{" "}
            <span className="select-all font-medium text-[var(--text-secondary)]">
              {req}
            </span>{" "}
            to confirm
          </label>
          <input
            autoFocus={i === 0}
            value={typed[i] ?? ""}
            onChange={(e) =>
              setTyped((prev) => {
                const next = [...prev];
                next[i] = e.target.value;
                return next;
              })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" && !confirmBlocked && !isImeComposing(e)) {
                e.preventDefault();
                onConfirm();
              }
            }}
            aria-label={`Type ${req} to confirm`}
            placeholder={req}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-cyan)]"
          />
        </div>
      ))}
      <div data-toast-clear {...freshEnter} className={`${title ? "mt-5" : "mt-4"} flex justify-end gap-2`}>
        <button
          ref={cancelRef}
          autoFocus={!mustType && !enterConfirms}
          onClick={onCancel}
          className={`rounded-lg border border-[var(--border)] ${title ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs"} font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]`}
        >
          {cancelLabel}
        </button>
        {secondaryLabel && onSecondary && (
          <button
            onClick={onSecondary}
            disabled={disabled}
            className={`rounded-lg border border-[var(--border)] ${title ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs"} font-medium ${secondaryVariant === "destructive" ? "text-[var(--accent-red-text)]" : "text-[var(--text-primary)]"} transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40`}
          >
            {secondaryLabel}
          </button>
        )}
        <button
          ref={confirmRef}
          autoFocus={enterConfirms}
          onClick={onConfirm}
          disabled={confirmBlocked}
          className={`${
            variant === "destructive" || title
              ? confirmClass
              : "rounded-lg bg-[var(--text-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-primary)] hover:opacity-90 disabled:opacity-40"
          } ${enterMark}`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
