import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useOutsideClick } from "../../hooks/useOutsideClick";
import { CheckIcon } from "../icons";

export interface SupportPickerItem {
  value: string;
  label: string;
  leading?: ReactNode;
  /** A word beside the name, such as the user's default. */
  badge?: string;
  /** Why the row can't be picked, such as an agent that isn't installed. */
  note?: string;
  disabled?: boolean;
}

export function SupportPicker({
  label,
  trigger,
  heading,
  items,
  selected,
  onSelect,
  footnote,
  align = "left",
  width = 292,
  disabled,
}: {
  label: string;
  trigger: ReactNode;
  heading: ReactNode;
  items: SupportPickerItem[];
  selected: string;
  onSelect: (value: string) => void;
  footnote?: string;
  align?: "left" | "right";
  width?: number;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useOutsideClick<HTMLDivElement>(() => setOpen(false), open);
  useDismissOnEscape(open, () => setOpen(false));

  return (
    <div ref={box} className="relative">
      {open && (
        <div
          role="menu"
          aria-label={label}
          style={{ width }}
          className={`absolute bottom-full z-20 mb-2 ${align === "left" ? "left-0" : "right-0"} rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.45)]`}
        >
          <p className="px-2 py-1.5 text-[11px] font-semibold tracking-[0.04em] text-[var(--text-muted)]">{heading}</p>
          {items.map((item) => {
            const checked = item.value === selected;
            return (
              <button
                key={item.value || "default"}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                disabled={item.disabled}
                onClick={() => {
                  onSelect(item.value);
                  setOpen(false);
                }}
                className={`flex h-[34px] w-full items-center gap-2.5 rounded-lg px-2 text-left text-[13px] text-[var(--text-primary)] transition-colors disabled:cursor-default disabled:text-[var(--text-muted)] ${
                  checked ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)] disabled:hover:bg-transparent"
                }`}
              >
                {item.leading}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.badge && (
                  <span className="shrink-0 whitespace-nowrap rounded-full px-[7px] text-[10.5px] font-medium leading-[18px] text-[var(--text-secondary)] shadow-[inset_0_0_0_1px_var(--border)]">
                    {item.badge}
                  </span>
                )}
                {item.note && <span className="shrink-0 text-[11.5px] text-[var(--text-muted)]">{item.note}</span>}
                <span className={`flex w-3 shrink-0 justify-center ${checked ? "" : "invisible"}`}>
                  <CheckIcon />
                </span>
              </button>
            );
          })}
          {footnote && (
            <p className="mt-1.5 border-t border-[var(--border)] px-2 pb-1 pt-2 text-[11.5px] leading-[1.45] text-[var(--text-muted)]">
              {footnote}
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs transition-colors hover:bg-[var(--bg-hover)] disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent ${
          open ? "bg-[var(--bg-active)]" : ""
        }`}
      >
        {trigger}
        <ChevronDown size={11} strokeWidth={2.4} className="text-[var(--text-muted)]" />
      </button>
    </div>
  );
}
