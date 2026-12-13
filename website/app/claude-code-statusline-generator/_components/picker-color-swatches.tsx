import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ANSI_COLORS, type AnsiColor } from "./claude-items";

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 };

export function PickerColorSwatches({
  label,
  value,
  onChange,
}: {
  label: string;
  value: AnsiColor;
  onChange: (color: AnsiColor) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const index = Math.max(
    0,
    ANSI_COLORS.findIndex((color) => color.id === value),
  );
  const current = ANSI_COLORS[index];

  useEffect(() => {
    if (!open) return;
    rootRef.current
      ?.querySelector<HTMLButtonElement>('[role="radio"][aria-checked="true"]')
      ?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key];
    if (step !== undefined) {
      event.preventDefault();
      const next = (index + step + ANSI_COLORS.length) % ANSI_COLORS.length;
      onChange(ANSI_COLORS[next].id);
      rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
    } else if (event.key === "Escape" || event.key === "Enter") {
      event.preventDefault();
      close();
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={`Color for ${label}: ${current.label}`}
        title={`Color: ${current.label}`}
        onClick={() => setOpen((was) => !was)}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-gray-100 dark:hover:bg-white/[0.06]"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#080808] ring-1 ring-gray-300 dark:ring-gray-600">
          <span className={`h-2.5 w-2.5 rounded-full bg-current ${current.className}`} />
        </span>
      </button>
      {open && (
        <div
          id={popoverId}
          data-on-dark
          role="radiogroup"
          aria-label={`Color for ${label}`}
          onKeyDown={onKeyDown}
          onBlur={(event) => {
            if (!rootRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
          }}
          className="absolute right-0 top-full z-30 mt-1.5 w-max rounded-xl border border-white/10 bg-[#0b0b0c] p-1.5 shadow-2xl shadow-black/40 motion-safe:animate-[switcher-in_140ms_cubic-bezier(0.2,0.9,0.3,1)_both]"
        >
          <div className="grid grid-cols-3 gap-1">
            {ANSI_COLORS.map((color) => {
              const checked = color.id === current.id;
              return (
                <button
                  key={color.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={color.label}
                  title={color.label}
                  tabIndex={checked ? 0 : -1}
                  onClick={() => {
                    onChange(color.id);
                    close();
                  }}
                  className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-white/[0.08] ${
                    checked ? "bg-white/[0.1] ring-1 ring-white/50" : ""
                  }`}
                >
                  <span className={`h-4 w-4 rounded-full bg-current ${color.className}`} />
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-center font-mono text-[11px] leading-5 text-zinc-400" aria-hidden>
            {current.label}
          </p>
        </div>
      )}
    </div>
  );
}
