import type { ReactNode } from "react";
import type { PageTones } from "./pageTones";

interface PagePanelButtonProps {
  tones: PageTones;
  onClick: () => void;
  children: ReactNode;
}

export function PagePanelButton({ tones, onClick, children }: PagePanelButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium outline-none transition-colors focus-visible:ring-1 focus-visible:ring-current ${tones.button}`}
    >
      {children}
    </button>
  );
}
