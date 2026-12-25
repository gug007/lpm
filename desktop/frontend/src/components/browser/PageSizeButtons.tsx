import { useBrowserWidths } from "../../store/browserWidths";
import { PageWidthLabel } from "./PageWidthLabel";
import { PAGE_SIZES } from "./pageSizes";

interface PageSizeButtonsProps {
  id: string;
  disabled: boolean;
  /** The page's real width while its pane has no room for the picked one. */
  squeezed: number | null;
}

/** The browser toolbar's page widths. Only the width changes: the page is told
 *  nothing about a device. */
export function PageSizeButtons({ id, disabled, squeezed }: PageSizeButtonsProps) {
  const width = useBrowserWidths((s) => s.widths[id] ?? null);
  const setWidth = useBrowserWidths((s) => s.setWidth);

  return (
    <div role="group" aria-label="Page width" className="flex shrink-0 items-center">
      {width !== null && <PageWidthLabel width={width} squeezed={squeezed} />}
      {PAGE_SIZES.map(({ size, Icon, title }) => (
        <button
          key={title}
          type="button"
          onClick={() => setWidth(id, size)}
          disabled={disabled}
          aria-pressed={width === size}
          aria-label={title}
          title={title}
          className={`flex h-7 w-6 items-center justify-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-40 ${
            width === size && !disabled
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
