import { useCodexAccountsOf } from "../../hooks/useCodexAccountsOf";
import { codexAccountLabel } from "../../store/codexAccounts";
import type { ConfigForm } from "../../visualConfigYaml";
import { accountOptions, INHERIT_OPTION } from "./accountOptions";
import { ConfigField } from "./ConfigField";
import { ConfigSelect } from "./ConfigSelect";
import { ManageAccountsLink } from "./ManageAccountsLink";

/** Which Codex login the project uses. Hidden until there is one to choose, or
 *  the project names one. */
export function CodexAccountField({
  projectName,
  form,
  onChange,
}: {
  // The project, whose machine's accounts are the ones offered.
  projectName: string;
  form: ConfigForm;
  onChange: (patch: Partial<ConfigForm>) => void;
}) {
  // Null while a paired machine's are loading, or from one too old to have them.
  const machine = useCodexAccountsOf(projectName);
  const accounts = machine?.accounts ?? [];
  const own = form.codexAccount;
  if (accounts.length === 0 && !own) return null;
  const unlisted = !!own && !accounts.some((a) => a.id === own);

  return (
    <div className="min-w-0">
      <ConfigField label="Codex account">
        <ConfigSelect
          value={own ?? (form.parentName ? INHERIT_OPTION : "")}
          onChange={(v) => onChange({ codexAccount: v === INHERIT_OPTION || (!v && !form.parentName) ? null : v })}
          invalid={unlisted && machine !== null}
          options={[
            ...(form.parentName ? [{ value: INHERIT_OPTION, label: "Inherit from parent" }] : []),
            { value: "", label: codexAccountLabel("", machine) },
            ...accountOptions(machine),
            ...(unlisted ? [{ value: own, label: machine ? "Removed account" : "Own account" }] : []),
          ]}
        />
      </ConfigField>
      <ManageAccountsLink projectName={projectName} />
    </div>
  );
}
