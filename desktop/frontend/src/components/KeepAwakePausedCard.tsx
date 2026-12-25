import type { KeepAwakeSession } from "../hooks/useKeepAwakeSession";
import { keepAwakePausedNote } from "../keepAwakeModes";
import { MACHINE } from "../machineWords";
import { KeepAwakeCardTitle } from "./KeepAwakeCardTitle";
import { KA_CHIP, KA_CHIP_OFF, KA_CHIP_ON } from "./keepAwakeStyles";

// The hover card while Keep awake is on but the machine isn't held: why, and the
// way out where there is one.
export function KeepAwakePausedCard({ session }: { session: KeepAwakeSession }) {
  const { state, error, set, setPrefs } = session;
  if (!state) return null;
  const onBattery = state.power === "battery";
  return (
    <span className="flex w-[232px] flex-col gap-1.5">
      <KeepAwakeCardTitle active={false}>Keep awake is paused</KeepAwakeCardTitle>
      <span className="text-[11.5px] leading-snug text-[var(--accent-amber-text)]" aria-live="polite">
        {keepAwakePausedNote(state, MACHINE.thisMachine)}
      </span>
      {error && <span className="text-[11px] leading-snug text-[var(--accent-red-text)]">{error}</span>}
      <span className="mt-0.5 flex items-center gap-1.5">
        {onBattery && (
          <button type="button" className={`${KA_CHIP} ${KA_CHIP_ON}`} onClick={() => setPrefs({ battery: true })}>
            Stay awake on battery
          </button>
        )}
        <button type="button" className={`${KA_CHIP} ${KA_CHIP_OFF}`} onClick={() => set("off")}>
          Turn off
        </button>
        {!onBattery && <span className="ml-auto text-[10.5px] text-[var(--text-muted)]">Click for more</span>}
      </span>
    </span>
  );
}
