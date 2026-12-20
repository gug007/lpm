import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

const PART =
  "flex shrink-0 items-center gap-1.5 whitespace-nowrap py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-40";

// Darkened so the white label reads on them in both themes.
const TONE = {
  merge: "bg-[color-mix(in_srgb,var(--accent-green)_60%,black)]",
  bypass: "bg-[color-mix(in_srgb,var(--accent-red)_70%,black)]",
};

/** The merge button, with an arrow beside it while `menu` is given. */
export function PrMergeSplitButton({
  tone = "merge",
  disabled = false,
  onClick,
  menu,
  children,
}: {
  tone?: keyof typeof TONE;
  disabled?: boolean;
  onClick?: () => void;
  menu?: { open: boolean; disabled: boolean; onToggle: () => void };
  children: ReactNode;
}) {
  return (
    <div className="flex">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`${PART} ${TONE[tone]} px-3 ${menu ? "rounded-l-md" : "rounded-md"}`}
      >
        {children}
      </button>
      {menu && (
        <button
          type="button"
          onClick={menu.onToggle}
          disabled={menu.disabled}
          aria-label="When and how to merge"
          aria-expanded={menu.open}
          title="When and how to merge"
          className={`${PART} ${TONE[tone]} rounded-r-md border-l border-white/30 px-1.5`}
        >
          <ChevronDown size={12} />
        </button>
      )}
    </div>
  );
}
