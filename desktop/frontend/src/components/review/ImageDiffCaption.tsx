import { formatBytes } from "../../syncApi";
import { formatImageMeta, type Size } from "../imageFit";

export type ImageTone = "before" | "after" | "plain";

const TONE: Record<ImageTone, string> = {
  before: "text-[var(--accent-red-text)]",
  after: "text-[var(--accent-green-text)]",
  plain: "text-[var(--text-secondary)]",
};

interface ImageDiffCaptionProps {
  label: string;
  tone: ImageTone;
  /** Null until it's drawn, and for a picture that has no size of its own. */
  natural: Size | null;
  bytes: number | null;
}

/** "After  512 × 512 · 24 KB" */
export function ImageDiffCaption({ label, tone, natural, bytes }: ImageDiffCaptionProps) {
  const meta = formatImageMeta(natural, bytes === null ? "" : formatBytes(bytes));
  return (
    <span className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap text-[11px]">
      <span className={`min-w-0 truncate font-medium ${TONE[tone]}`}>{label}</span>
      {meta && <span className="shrink-0 tabular-nums text-[var(--text-muted)]">{meta}</span>}
    </span>
  );
}
