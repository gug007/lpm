import { MoveHorizontal } from "lucide-react";
import { useRef, useState } from "react";
import { useBrowserWidths } from "../../store/browserWidths";
import { CodeIcon, MoonIcon, MoreHorizontalIcon, MousePointerClickIcon, SunIcon } from "../icons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { MenuCheck } from "../ui/MenuCheck";
import type { BrowserToolsProps } from "./BrowserTools";
import { HAS_PAGE_THEME, INSPECT_LABEL, inspectPage, pageThemeLabel } from "./browserToolActs";
import { PAGE_SIZES, squeezedText } from "./pageSizes";
import { TOOLBAR_BTN } from "./toolbarButton";

/** The same tools behind one button, for a pane with no room for them. */
export function BrowserToolsMenu({ id, disabled, squeezed, pick, dark, onToggleDark }: BrowserToolsProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const width = useBrowserWidths((s) => s.widths[id] ?? null);
  const setWidth = useBrowserWidths((s) => s.setWidth);
  const narrower = squeezed !== null && width !== null ? squeezedText(squeezed, width) : null;
  const dragged = width !== null && !PAGE_SIZES.some(({ size }) => size === width);
  const sizes = dragged ? [...PAGE_SIZES, { size: width, Icon: MoveHorizontal, title: `${width} px` }] : PAGE_SIZES;

  const act = (run: () => void) => () => {
    setOpen(false);
    run();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`${TOOLBAR_BTN} ${open ? "bg-[var(--bg-active)] !text-[var(--text-primary)]" : narrower ? "!text-[var(--accent-amber-text)]" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={narrower ? `Page tools. ${narrower}` : "Page tools"}
        title={narrower ?? "Page tools"}
      >
        <MoreHorizontalIcon />
      </button>
      {open && buttonRef.current && (
        <ContextMenuShell anchor={buttonRef.current} align="end" minWidth={216} onClose={() => setOpen(false)}>
          {sizes.map(({ size, Icon, title }) => (
            <ContextMenuItem
              key={title}
              label={title}
              description={size === width ? narrower : undefined}
              icon={<Icon size={14} />}
              trailing={<MenuCheck on={!disabled && size === width} />}
              checked={!disabled && size === width}
              disabled={disabled}
              onClick={act(() => setWidth(id, size))}
            />
          ))}
          <ContextMenuSeparator />
          <ContextMenuItem
            label={pick.picking ? "Stop picking" : "Pick an element"}
            icon={<MousePointerClickIcon />}
            disabled={disabled}
            onClick={act(() => void pick.toggle())}
          />
          <ContextMenuItem
            label={INSPECT_LABEL}
            icon={<CodeIcon />}
            disabled={disabled}
            onClick={act(() => inspectPage(id))}
          />
          {HAS_PAGE_THEME && (
            <ContextMenuItem
              label={pageThemeLabel(dark)}
              icon={dark ? <SunIcon /> : <MoonIcon />}
              onClick={act(onToggleDark)}
            />
          )}
        </ContextMenuShell>
      )}
    </>
  );
}
