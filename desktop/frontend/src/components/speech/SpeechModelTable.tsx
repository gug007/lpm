import { useRef, type KeyboardEvent } from "react";
import { useSpeechPricing } from "../../hooks/useSpeechPricing";
import { familyTitle, monthPrice, PRICE_PER, speechPrice, type SpeechModel } from "../../speech";
import { SpeechMonthEstimate } from "./SpeechMonthEstimate";
import { SpeechModelTableRow } from "./SpeechModelTableRow";

const STEP: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

function grouped(models: SpeechModel[]): [string, SpeechModel[]][] {
  const groups: [string, SpeechModel[]][] = [];
  for (const m of models) {
    const title = familyTitle(m);
    const last = groups[groups.length - 1];
    if (last?.[0] === title) last[1].push(m);
    else groups.push([title, [m]]);
  }
  return groups;
}

// Every model at once, so they compare without opening anything: grouped by
// the API (and key) each uses, what each is good for, and its price beside a
// bar on one scale, and with an estimate on, what a month of it costs. A
// radio group: arrow keys move the pick.
export function SpeechModelTable({
  models,
  value,
  onChange,
}: {
  models: SpeechModel[];
  value: SpeechModel;
  onChange: (model: SpeechModel) => void;
}) {
  const { unit, monthHours } = useSpeechPricing();
  const radios = useRef(new Map<string, HTMLButtonElement>());
  const groups = grouped(models);
  const ordered = groups.flatMap(([, ms]) => ms);
  // Each provider's default, or what takes over from it once it's retiring.
  const recommended = new Set(models.filter((m) => m.isDefault).map((m) => (m.retires && m.replacedBy) || m.id));
  const most = Math.max(...models.map((m) => m.centsPerMinute));
  // On a square-root scale, so the cheap models' bars still differ.
  const bar = (m: SpeechModel) => `${Math.max(6, Math.round(Math.sqrt(m.centsPerMinute / most) * 100))}%`;

  const onKeyDown = (e: KeyboardEvent) => {
    const at = ordered.findIndex((m) => m.id === value.id);
    const to = e.key === "Home" ? 0 : e.key === "End" ? ordered.length - 1 : STEP[e.key] ? at + STEP[e.key] : null;
    if (to === null) return;
    e.preventDefault();
    const next = ordered[Math.min(ordered.length - 1, Math.max(0, to))];
    if (next.id !== value.id) onChange(next);
    radios.current.get(next.id)?.focus();
  };

  return (
    <div className="mt-3">
      <div
        role="radiogroup"
        aria-label="Speech model"
        onKeyDown={onKeyDown}
        className="overflow-hidden rounded-lg border border-[var(--border)]"
      >
        <table className="w-full table-fixed border-separate border-spacing-0 text-left">
          <thead>
            <tr className="text-[11px] text-[var(--text-muted)]">
              <th scope="col" className="w-[42%] px-3 py-1.5 font-medium">
                Model
              </th>
              <th scope="col" className="px-3 py-1.5 font-medium">
                Good for
              </th>
              <th scope="col" className="w-[26%] px-3 py-1.5 text-right font-medium">
                {PRICE_PER[unit].column}
              </th>
            </tr>
          </thead>
          {groups.map(([title, ms]) => {
            const [name, ...rest] = title.split(" · ");
            return (
              <tbody key={title}>
                <tr>
                  <th scope="rowgroup" colSpan={3} className="border-t border-[var(--border)] px-3 pt-2.5 pb-1 font-normal">
                    <span className="text-[10.5px] font-semibold tracking-[0.05em] text-[var(--text-secondary)] uppercase">
                      {name}
                    </span>
                    {rest.length > 0 && (
                      <span className="ml-2 text-[11px] text-[var(--text-muted)]">{rest.join(" · ")}</span>
                    )}
                  </th>
                </tr>
                {ms.map((m) => (
                  <SpeechModelTableRow
                    key={m.id}
                    model={m}
                    selected={m.id === value.id}
                    recommended={recommended.has(m.id)}
                    price={speechPrice(m.centsPerMinute, unit)}
                    month={monthHours === null ? null : monthPrice(m.centsPerMinute, monthHours)}
                    bar={bar(m)}
                    onPick={onChange}
                    radioRef={(el) => (el ? radios.current.set(m.id, el) : radios.current.delete(m.id))}
                  />
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
      <SpeechMonthEstimate hours={monthHours} />
    </div>
  );
}
