import { useState } from "react";
import { RowLink } from "./RowLink";
import { RowMenuPanel } from "./RowMenuPanel";
import type { RowMenuItem } from "./RowMenu";

// The actions an opened computer rarely needs, behind one text link.
export function MoreLink({ items }: { items: RowMenuItem[] }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <RowLink
        label="More…"
        expanded={anchor !== null}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      />
      {anchor && <RowMenuPanel anchor={anchor} align="start" items={items} onClose={() => setAnchor(null)} />}
    </>
  );
}
