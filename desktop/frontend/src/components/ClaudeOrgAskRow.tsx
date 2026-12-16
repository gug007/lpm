import { toast } from "../notifications/toast";
import { rowProps } from "../settings-registry";
import { SettingsRow } from "./SettingsRow";
import { useSettingsTarget } from "./settings/settingsTarget";
import { Toggle } from "./ui/Toggle";

/** Settings › Accounts & usage › Claude: whether picking an organization's
 *  account asks first, for the projects on the machine Settings shows. */
export function ClaudeOrgAskRow({ refresh }: { refresh: () => Promise<void> }) {
  const { machine, settings, update } = useSettingsTarget();
  const on = settings.askOrgAccount !== false;
  const row = rowProps("ai.askOrgAccount");

  const toggle = async () => {
    try {
      await update({ askOrgAccount: !on });
      // A paired machine's setting is kept with its accounts too.
      if (machine.kind === "peer") await refresh();
    } catch (err) {
      toast.error(String(err));
    }
  };

  return (
    <SettingsRow {...row}>
      <Toggle enabled={on} onChange={() => void toggle()} aria-label={row.label} />
    </SettingsRow>
  );
}
