import { useRef, useState } from "react";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { Tooltip } from "../ui/Tooltip";
import { IconBtn } from "./IconBtn";
import { LayoutsIcon } from "./icons";
import { LayoutMenuItems, type PaneLayoutsProps } from "./LayoutMenuItems";
import type { LayoutNaming } from "./LayoutNameModal";

/** The pane header's button for the layouts menu. */
export function PaneLayoutsButton({ onName, ...layouts }: PaneLayoutsProps & { onName: (naming: LayoutNaming) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const toggle = () => {
    if (menu) return setMenu(null);
    const r = ref.current?.getBoundingClientRect();
    if (r) setMenu({ x: r.right, y: r.bottom + 4 });
  };

  return (
    <span ref={ref} className="inline-flex" onMouseDown={(e) => e.stopPropagation()}>
      <Tooltip content="Layouts" side="bottom" align="end" disabled={!!menu}>
        <IconBtn onClick={toggle} ariaLabel="Layouts" active={!!menu}>
          <LayoutsIcon />
        </IconBtn>
      </Tooltip>
      {menu && (
        <ContextMenuShell x={menu.x} y={menu.y} align="end" minWidth={220} onClose={() => setMenu(null)}>
          <LayoutMenuItems {...layouts} onClose={() => setMenu(null)} onName={onName} />
        </ContextMenuShell>
      )}
    </span>
  );
}
