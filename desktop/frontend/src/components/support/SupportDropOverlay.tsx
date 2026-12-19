import { FileUp } from "lucide-react";

// Over the support window while files are dragged onto lpm: wherever they
// land, they go with the report.
export function SupportDropOverlay() {
  return (
    <div className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--accent-blue)] bg-[var(--bg-primary)]/90">
      <FileUp size={28} className="text-[var(--accent-blue-text)]" aria-hidden="true" />
      <span className="text-[15px] font-semibold text-[var(--text-primary)]">Drop to attach</span>
      <span className="text-[13px] text-[var(--text-muted)]">Screenshots, logs, configs and other files</span>
    </div>
  );
}
