import { shortDate, type SpeechModel } from "../../speech";

const CELL = "border-t border-[var(--border)] px-3 py-2";

// One model in the comparison table: picked by clicking anywhere on the row,
// or with the keyboard on its radio button.
export function SpeechModelTableRow({
  model,
  selected,
  recommended,
  price,
  month,
  bar,
  onPick,
  radioRef,
}: {
  model: SpeechModel;
  selected: boolean;
  recommended: boolean;
  price: string;
  // What a month of it costs, with the estimate on.
  month: string | null;
  // The bar's width beside the price, as a CSS length.
  bar: string;
  onPick: (model: SpeechModel) => void;
  radioRef: (el: HTMLButtonElement | null) => void;
}) {
  return (
    <tr
      onClick={() => onPick(model)}
      className={`cursor-pointer transition-colors ${
        selected ? "bg-[color-mix(in_srgb,var(--accent-violet)_9%,transparent)]" : "hover:bg-[var(--bg-hover)]"
      }`}
    >
      <td className={CELL}>
        <button
          ref={radioRef}
          type="button"
          role="radio"
          aria-checked={selected}
          tabIndex={selected ? 0 : -1}
          className="flex w-full items-center gap-2.5 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40"
        >
          <span
            aria-hidden
            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border-[1.5px] ${
              selected ? "border-[var(--accent-violet)]" : "border-[var(--text-muted)]"
            }`}
          >
            {selected && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-violet)]" />}
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-[12.5px] font-medium text-[var(--text-primary)]">{model.label}</span>
            {recommended && (
              <span className="rounded-full bg-[color-mix(in_srgb,var(--accent-violet)_14%,transparent)] px-1.5 py-px text-[10px] font-semibold text-[var(--accent-violet)]">
                Recommended
              </span>
            )}
          </span>
        </button>
      </td>
      <td
        className={`${CELL} text-[11.5px] leading-snug ${
          model.retires ? "text-[var(--accent-amber-text)]" : "text-[var(--text-secondary)]"
        }`}
      >
        {model.retires ? `Stops working ${shortDate(model.retires)}` : model.blurb}
      </td>
      <td className={CELL}>
        <span className="flex items-center justify-end gap-2.5">
          <span aria-hidden className="h-1 w-12 shrink-0 overflow-hidden rounded-full bg-[var(--bg-active)]">
            <span
              className={`block h-full rounded-full ${
                selected ? "bg-[var(--accent-violet)]" : "bg-[color-mix(in_srgb,var(--accent-violet)_45%,transparent)]"
              }`}
              style={{ width: bar }}
            />
          </span>
          <span className="min-w-[4.5rem] text-right text-[12px] text-[var(--text-primary)] tabular-nums">{price}</span>
        </span>
        {month && (
          <span className="mt-0.5 block text-right text-[11px] text-[var(--accent-violet-text)] tabular-nums">
            {month} a month
          </span>
        )}
      </td>
    </tr>
  );
}
