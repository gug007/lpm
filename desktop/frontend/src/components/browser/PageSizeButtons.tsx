import { Monitor, Smartphone, Tablet } from "lucide-react";
import { useBrowserWidths } from "../../store/browserWidths";
import { PAGE_WIDTHS, pageSizeOf, type PageSize } from "./pageWidth";

const SIZES: { size: PageSize; Icon: typeof Monitor; title: string }[] = [
  { size: "full", Icon: Monitor, title: "Full width" },
  { size: "tablet", Icon: Tablet, title: `Tablet width, ${PAGE_WIDTHS.tablet} px` },
  { size: "phone", Icon: Smartphone, title: `Phone width, ${PAGE_WIDTHS.phone} px` },
];

/** The browser toolbar's page widths. Only the width changes: the page is told
 *  nothing about a device. */
export function PageSizeButtons({ id, disabled }: { id: string; disabled: boolean }) {
  const width = useBrowserWidths((s) => s.widths[id] ?? null);
  const setWidth = useBrowserWidths((s) => s.setWidth);
  const current = pageSizeOf(width);

  return (
    <div role="group" aria-label="Page width" className="flex shrink-0 items-center">
      {width !== null && (
        <span className="px-1 text-[10px] tabular-nums text-[var(--text-muted)]">{width}</span>
      )}
      {SIZES.map(({ size, Icon, title }) => (
        <button
          key={size}
          type="button"
          onClick={() => setWidth(id, size === "full" ? null : PAGE_WIDTHS[size])}
          disabled={disabled}
          aria-pressed={current === size}
          aria-label={title}
          title={title}
          className={`flex h-7 w-6 items-center justify-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-40 ${
            current === size && !disabled
              ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}
