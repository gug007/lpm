import type { ReactNode, RefObject } from "react";
import { SidebarFloatCard } from "./SidebarFloatCard";

const WIDTH = 300;

interface SidebarRowCardProps {
  anchorRef: RefObject<HTMLElement | null>;
  // Beside the whole row rather than beside the anchor itself.
  besideItsRow?: boolean;
  // Measured again when it changes, as the card's height may have.
  measureKey: unknown;
  ariaLabel: string;
  projectLabel: string;
  meta?: ReactNode;
  action?: { label: string; run: () => void };
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClose: () => void;
  children: ReactNode;
}

// A card floating beside a sidebar row's detail on hover: the project's name,
// maybe one action at the right of its header, and what it lists.
export function SidebarRowCard(props: SidebarRowCardProps) {
  const { besideItsRow, projectLabel, meta, action, onClose, children } = props;
  return (
    <SidebarFloatCard
      anchorRef={props.anchorRef}
      beside={besideItsRow ? "[data-project-row]" : undefined}
      width={WIDTH}
      measureKey={props.measureKey}
      ariaLabel={props.ariaLabel}
      className="py-2"
      onPointerEnter={props.onPointerEnter}
      onPointerLeave={props.onPointerLeave}
      onClose={onClose}
    >
      <div className="flex items-baseline gap-2 px-3 pb-1.5">
        <span className="min-w-0 truncate text-[12px] font-semibold text-[var(--text-primary)]">{projectLabel}</span>
        {meta}
        {action && (
          <button
            type="button"
            onClick={() => {
              onClose();
              action.run();
            }}
            className="ml-auto shrink-0 text-[11px] text-[var(--accent-blue)] hover:underline"
          >
            {action.label}
          </button>
        )}
      </div>
      {children}
    </SidebarFloatCard>
  );
}
