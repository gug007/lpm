import { itemTitle, type DiskCleaned, type DiskItem } from "../../diskItems";
import { CARD_CLASS } from "../ui/fields";
import { DiskSection } from "./DiskSection";

/** What a cleanup left where it was, and why. */
export function DiskProblems({
  items,
  results,
}: {
  items: DiskItem[];
  results: Readonly<Record<string, DiskCleaned>>;
}) {
  return (
    <DiskSection title="Not fully cleaned">
      <ul className={`flex select-text flex-col gap-2.5 px-4 py-3.5 text-[12px] ${CARD_CLASS}`}>
        {items.map((item) => (
          <li key={item.id}>
            <span className="font-medium text-[var(--text-primary)]">{itemTitle(item)}</span>{" "}
            <span className="text-[var(--text-secondary)]">{results[item.id]?.problem}</span>
          </li>
        ))}
      </ul>
    </DiskSection>
  );
}
