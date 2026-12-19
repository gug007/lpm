import type { LucideIcon } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";

// One report on lpm's GitHub: its number and title, which open it, and a line
// on where it stands.
export function SupportReportRow({
  icon: Icon,
  tone,
  report: { number, title, url },
  meta,
}: {
  icon: LucideIcon;
  tone: string;
  report: { number: number; title: string; url: string };
  meta: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <button
        type="button"
        onClick={() => BrowserOpenURL(url)}
        className="flex min-w-0 items-start gap-2 text-left text-[13.5px] font-medium text-[var(--text-primary)] hover:underline"
      >
        <Icon size={15} className={`mt-[3px] shrink-0 ${tone}`} aria-hidden="true" />
        <span className="min-w-0 break-words">
          <span className="text-[var(--text-muted)]">#{number}</span> {title}
        </span>
      </button>
      <span className="pl-[23px] text-xs text-[var(--text-muted)]">{meta}</span>
    </div>
  );
}
