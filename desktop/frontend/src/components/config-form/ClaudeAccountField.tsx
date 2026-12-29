import { MAIN_LOGIN, SAME_AS_SETTINGS, accountLabel } from "../../claudePoolText";
import { mainAccountsText } from "../../claudeProjectPool";
import { useClaudeAccountsOf } from "../../hooks/useClaudeAccountsOf";
import type { ConfigForm } from "../../visualConfigYaml";
import { accountOptions, INHERIT_OPTION } from "./accountOptions";
import { ConfigField } from "./ConfigField";
import { ConfigSelect } from "./ConfigSelect";
import { ManageAccountsLink } from "./ManageAccountsLink";

const MAIN_OPTION = "__main__";
const LIST_OPTION = "__list__";

// Which option the Claude account select shows for the project's own keys.
function claudeChoiceValue(form: ConfigForm): string {
  if (form.claudeAccount !== null) return form.claudeAccount;
  if (form.claudeAccounts?.length) return LIST_OPTION;
  if (form.claudeAccounts) return MAIN_OPTION;
  return form.parentName ? INHERIT_OPTION : MAIN_OPTION;
}

function claudeChoicePatch(value: string, form: ConfigForm): Partial<ConfigForm> {
  if (value === LIST_OPTION) return {};
  if (value === INHERIT_OPTION) return { claudeAccount: null, claudeAccounts: null };
  if (value === MAIN_OPTION) return { claudeAccount: null, claudeAccounts: form.parentName ? [] : null };
  return { claudeAccount: value, claudeAccounts: null };
}

export function ClaudeAccountField({
  projectName,
  form,
  onChange,
}: {
  // The project, whose machine's accounts are the ones offered.
  projectName: string;
  form: ConfigForm;
  onChange: (patch: Partial<ConfigForm>) => void;
}) {
  // Null while a paired machine's are loading, or from one too old to share them.
  const machine = useClaudeAccountsOf(projectName);
  const accounts = machine?.accounts ?? [];
  const pool = machine?.pool ?? null;
  const nameOf = (id: string) => accountLabel(id, pool, accounts);
  const unlisted = Boolean(form.claudeAccount) && !accounts.some((a) => a.id === form.claudeAccount);

  return (
    <div className="min-w-0">
      <ConfigField label="Claude account">
        <ConfigSelect
          value={claudeChoiceValue(form)}
          onChange={(v) => onChange(claudeChoicePatch(v, form))}
          invalid={unlisted && machine !== null}
          options={[
            ...(form.parentName ? [{ value: INHERIT_OPTION, label: "Inherit from parent" }] : []),
            { value: MAIN_OPTION, label: `${SAME_AS_SETTINGS} — ${mainAccountsText(pool, nameOf)}` },
            ...(form.claudeAccounts?.length ? [{ value: LIST_OPTION, label: "Own list (set in the project menu)" }] : []),
            { value: "", label: nameOf(MAIN_LOGIN) },
            ...accountOptions(machine),
            ...(unlisted && form.claudeAccount
              ? [
                  {
                    value: form.claudeAccount,
                    label: machine ? "Removed account" : "Own account (set in the project menu)",
                  },
                ]
              : []),
          ]}
        />
      </ConfigField>
      <ManageAccountsLink projectName={projectName} />
    </div>
  );
}
