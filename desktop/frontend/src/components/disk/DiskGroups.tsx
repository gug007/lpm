import type { ReactNode } from "react";
import type { DiskGroupRow as Group } from "../../diskItems";
import { CARD_CLASS } from "../ui/fields";
import { DiskGroupRow } from "./DiskGroupRow";
import { DiskSection } from "./DiskSection";

export function DiskGroups({
  title,
  text,
  groups,
  children,
}: {
  title: string;
  text: string;
  groups: Group[];
  // A last row, there even without a group.
  children?: ReactNode;
}) {
  if (groups.length === 0 && !children) return null;
  return (
    <DiskSection title={title} text={text}>
      <div className={`divide-y divide-[var(--border)] ${CARD_CLASS}`}>
        {groups.map((group) => (
          <DiskGroupRow key={group.id} group={group} />
        ))}
        {children}
      </div>
    </DiskSection>
  );
}
