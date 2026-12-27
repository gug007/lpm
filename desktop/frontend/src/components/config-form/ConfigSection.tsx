import { Children, Fragment, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";
import { CAPS_LABEL } from "../settings/sectionStyles";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { CARD_CLASS } from "../ui/fields";
import { CountBadge } from "../ui/CountBadge";
import { ConfigRemovedRow } from "./ConfigRemovedRow";

export interface RemovedLine {
  label: string;
  profiles: string[];
  // How many of the section's rows come before it.
  at: number;
  onUndo: () => void;
}

interface ConfigSectionProps {
  title: string;
  count: number;
  icon: LucideIcon;
  addLabel: string;
  onAdd: () => void;
  // Rows taken out, in the order they stood.
  removed: RemovedLine[];
  children: ReactNode;
}

export function ConfigSection({ title, count, icon: Icon, addLabel, onAdd, removed, children }: ConfigSectionProps) {
  const rows = Children.toArray(children);
  if (rows.length === 0 && removed.length === 0) return null;
  const removedAt = (at: number) =>
    removed.flatMap((line, i) =>
      line.at === at ? [<ConfigRemovedRow key={`removed-${i}`} label={line.label} profiles={line.profiles} onUndo={line.onUndo} />] : [],
    );
  return (
    <section className="mt-8">
      <div className="mb-2 flex items-center gap-2 pl-1">
        <Icon size={13} strokeWidth={1.9} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
        <h2 className={CAPS_LABEL}>{title}</h2>
        <CountBadge count={count} label={title.toLowerCase()} tone="neutral" />
        <button type="button" onClick={onAdd} className={`${BTN_SECONDARY_SM} ml-auto flex items-center gap-1`}>
          <Plus size={13} strokeWidth={2} />
          {addLabel}
        </button>
      </div>
      <div className={`divide-y divide-[var(--border)] overflow-hidden ${CARD_CLASS}`}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {removedAt(i)}
            {row}
          </Fragment>
        ))}
        {removedAt(rows.length)}
      </div>
    </section>
  );
}
