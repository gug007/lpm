import { Monitor, Moon, Sun } from "lucide-react";
import { rowProps } from "../../settings-registry";
import { SettingsRow } from "../SettingsRow";
import { SettingsSection } from "../SettingsSection";
import { Toggle } from "../ui/Toggle";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { openRowLayoutDialog } from "../../store/rowLayoutDialog";
import { AboutSection } from "./AboutSection";
import { DefaultDirectoryRow } from "./DefaultDirectoryRow";
import { InterfaceSizeRow } from "./InterfaceSizeRow";
import { KeepAwakeSection } from "./KeepAwakeSection";
import { OpenAtLoginSection } from "./OpenAtLoginSection";
import { PeerAboutSection } from "./PeerAboutSection";
import { PrivacySection } from "./PrivacySection";
import { SegmentButton } from "./SegmentButton";
import { useRowReach, useSettingsTarget } from "./settingsTarget";
import { TerminalThemeFit } from "./TerminalThemeFit";
import { useMachineWords } from "./useMachineWords";

const THEMES = [
  { theme: "light", label: "Light", Icon: Sun },
  { theme: "dark", label: "Dark", Icon: Moon },
  { theme: "system", label: "System", Icon: Monitor },
] as const;

export function GeneralPane() {
  const { machine, settings, update } = useSettingsTarget();
  const shows = useRowReach();
  const names = useMachineWords();

  return (
    <>
      {shows("general.theme") && (
        <SettingsSection title="Look and feel">
          <SettingsRow
            {...rowProps("general.theme", { names })}
            below={<TerminalThemeFit settings={settings} update={update} />}
          >
            <div className="flex rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] p-0.5">
              {THEMES.map(({ theme, label, Icon }) => (
                <SegmentButton
                  key={theme}
                  label={label}
                  icon={<Icon size={12} strokeWidth={2} />}
                  active={settings.theme === theme}
                  onClick={() => void update({ theme })}
                />
              ))}
            </div>
          </SettingsRow>
          {shows("general.interfaceSize") && <InterfaceSizeRow />}
        </SettingsSection>
      )}

      <OpenAtLoginSection />

      <SettingsSection title="Projects">
        {shows("general.doubleClick") && (
          <SettingsRow {...rowProps("general.doubleClick")}>
            <Toggle
              aria-label="Double-click to start/stop"
              enabled={settings.doubleClickToToggle}
              onChange={(v) => void update({ doubleClickToToggle: v })}
            />
          </SettingsRow>
        )}
        {shows("general.stopServicesOnQuit") && (
          <SettingsRow {...rowProps("general.stopServicesOnQuit")}>
            <Toggle
              aria-label="Stop services when lpm quits"
              enabled={!!settings.stopServicesOnQuit}
              onChange={(v) => void update({ stopServicesOnQuit: v })}
            />
          </SettingsRow>
        )}
        {machine.kind === "local" && shows("general.sidebarRows") && (
          <SettingsRow {...rowProps("general.sidebarRows")}>
            <button type="button" className={BTN_SECONDARY_SM} onClick={openRowLayoutDialog}>
              Customize…
            </button>
          </SettingsRow>
        )}
        <DefaultDirectoryRow />
      </SettingsSection>

      <KeepAwakeSection />

      <PrivacySection />

      {machine.kind === "local" ? <AboutSection /> : <PeerAboutSection version={machine.version} />}
    </>
  );
}
