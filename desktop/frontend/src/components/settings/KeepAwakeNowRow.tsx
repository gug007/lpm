import type { KeepAwakeMode, KeepAwakeState } from "../../keepAwake";
import { keepAwakePausedNote, modeChoiceLabel, modeChoices, setTimeHint } from "../../keepAwakeModes";
import { rowProps } from "../../settings-registry";
import { DEFAULT_SIDEBAR_NAV } from "../../sidebarNav";
import { useSettingsStore } from "../../store/settings";
import { SettingsRow } from "../SettingsRow";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { useSettingsTarget } from "./settingsTarget";
import { useMachineWords } from "./useMachineWords";

// Whether Keep awake is on, and turning it on: the sidebar menu's own choices.
export function KeepAwakeNowRow({
  state,
  endsAt,
  error,
  onMode,
}: {
  state: KeepAwakeState;
  endsAt: number | null;
  error: string | null;
  onMode: (mode: KeepAwakeMode) => void;
}) {
  const { machine } = useSettingsTarget();
  const names = useMachineWords();
  const inSidebar = useSettingsStore((s) => (s.sidebarNavInSidebar ?? DEFAULT_SIDEBAR_NAV).includes("awake"));
  const row = rowProps("general.keepAwake", {
    names,
    // The cup speaks for this machine alone.
    description: setTimeHint({ inSidebar, cupShown: machine.kind === "local" && state.mode !== "off" }),
  });
  const paused = keepAwakePausedNote(state, names.thisMachine);
  return (
    <SettingsRow
      {...row}
      below={
        <>
          {paused && <p className="mt-1 text-[11px] text-[var(--accent-amber-text)]">{paused}</p>}
          {error && <p className="mt-1 text-[11px] text-[var(--accent-red-text)]">{error}</p>}
        </>
      }
    >
      <AnchoredSelect
        value={state.mode}
        options={modeChoices(state.mode)}
        onChange={(mode) => {
          if (mode !== state.mode) onMode(mode);
        }}
        label={(mode) => modeChoiceLabel(mode, endsAt, Date.now())}
        ariaLabel={row.label}
        panelWidth={200}
        triggerClassName="w-44"
      />
    </SettingsRow>
  );
}
