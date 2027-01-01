import { useState } from "react";
import type { GenerateProvider } from "../../generate";
import { forgetSpeechVoices } from "../../hooks/useSpeechVoices";
import { keyRemovalText } from "../../keyUses";
import { rowProps, type SettingsRowId } from "../../settings-registry";
import { KeyNote, type KeyOutcome } from "../KeyNote";
import { OpenAIKeyField } from "../OpenAIKeyField";
import { SettingsRow } from "../SettingsRow";
import { KeyLinks } from "../speech/KeyLinks";
import { useSettingsTarget } from "./settingsTarget";

// A provider's key on the machine Settings shows: saved there, never read back.
export function GenerateKeyRow({
  id,
  provider,
  placeholder,
  saved,
  onChange,
}: {
  id: SettingsRowId;
  provider: GenerateProvider;
  placeholder: string;
  saved: boolean | null;
  onChange: () => void;
}) {
  const { machine, commands } = useSettingsTarget();
  const row = rowProps(id);
  const where = machine.kind === "local" ? "this computer" : machine.name;
  const changed = <T,>(outcome: T): T => {
    forgetSpeechVoices(commands.speech, provider);
    onChange();
    return outcome;
  };
  const [note, setNote] = useState<KeyOutcome | null>(null);
  const description =
    note ? <KeyNote note={note} /> : saved === null ? "Checking…" : saved ? `${row.description}. Saved on ${where}` : row.description;

  return (
    <SettingsRow
      id={row.id}
      label={row.label}
      description={description}
      below={saved === false ? <KeyLinks keyId={provider} /> : undefined}
    >
      <OpenAIKeyField
        saved={saved}
        placeholder={placeholder}
        who={row.label}
        note={note}
        onNote={setNote}
        onSave={(key) => commands.generate.setKey(provider, key).then(changed)}
        removal={keyRemovalText(provider, where)}
        onClear={() => commands.generate.clearKey(provider).then(changed)}
      />
    </SettingsRow>
  );
}
