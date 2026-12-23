import { useImageDiffWay } from "./imageDiffWay";

/** On a changed SVG: what it draws, or the text it is. */
export function SvgViewToggle() {
  const picture = useImageDiffWay((s) => s.svgPicture);
  const setPicture = useImageDiffWay((s) => s.setSvgPicture);
  return (
    <button
      type="button"
      onClick={() => setPicture(!picture)}
      className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      {picture ? "Show text" : "Show picture"}
    </button>
  );
}
