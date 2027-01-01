import { EXPORT_EXTRA_NAME, EXPORT_EXTRAS, type ExportExtra } from "../../configExport";
import { TickBox } from "../ui/TickBox";

/** What goes along in an export besides the projects, templates and settings. */
export function ExportExtraBoxes({
  on,
  disabled,
  onChange,
}: {
  on: readonly ExportExtra[];
  disabled: boolean;
  onChange: (on: ExportExtra[]) => void;
}) {
  return (
    <div role="group" aria-label="Also export" className="mt-2.5 mb-2 flex flex-wrap gap-x-[18px] gap-y-1.5">
      {EXPORT_EXTRAS.map((extra) => {
        const ticked = on.includes(extra);
        return (
          <button
            key={extra}
            type="button"
            role="checkbox"
            aria-checked={ticked}
            disabled={disabled}
            onClick={() => onChange(EXPORT_EXTRAS.filter((e) => (e === extra ? !ticked : on.includes(e))))}
            className="flex items-center gap-[7px] rounded-[4.5px] text-xs text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cyan)]/60"
          >
            <TickBox on={ticked} />
            {EXPORT_EXTRA_NAME[extra]}
          </button>
        );
      })}
    </div>
  );
}
