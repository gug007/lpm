import { rowProps } from "../../settings-registry";
import { AI_CLI_OPTIONS } from "../../types";
import { SettingsRow } from "../SettingsRow";
import { SettingsSelect } from "../SettingsSelect";
import { useMachineAICLIs } from "./useMachineAICLIs";
import { useRowReach, useSettingsTarget } from "./settingsTarget";

const AGENTS = AI_CLI_OPTIONS.filter((o) => o.value !== "claude");

// Settings › Git › Written by AI: what a run writing a commit message or other
// text does when its Claude account is out: offer the accounts with room, or
// switch by itself, and once every account is out, stop or use another agent.
export function AILimitRows() {
  const { settings, update, machine } = useSettingsTarget();
  const shows = useRowReach();
  const installed = useMachineAICLIs(machine);
  const fallback = settings.aiLimitFallback ?? "";
  const agents = AGENTS.filter((o) => installed?.[o.value] || o.value === fallback);

  return (
    <>
      {shows("ai.onLimit") && (
        <SettingsRow {...rowProps("ai.onLimit")}>
          <SettingsSelect
            aria-label="When the Claude account hits a limit"
            value={settings.aiOnLimit ?? ""}
            onChange={(e) => void update({ aiOnLimit: e.target.value === "switch" ? "switch" : undefined })}
          >
            <option value="">Ask me</option>
            <option value="switch">Switch to an account with room</option>
          </SettingsSelect>
        </SettingsRow>
      )}
      {shows("ai.limitFallback") && (
        <SettingsRow {...rowProps("ai.limitFallback")}>
          <SettingsSelect
            aria-label="When every account is at a limit"
            value={fallback}
            onChange={(e) => void update({ aiLimitFallback: e.target.value || undefined })}
          >
            <option value="">Stop</option>
            {agents.map((o) => (
              <option key={o.value} value={o.value}>
                Write it with {o.label}
              </option>
            ))}
          </SettingsSelect>
        </SettingsRow>
      )}
    </>
  );
}
