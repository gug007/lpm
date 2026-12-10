import type { SpeechKeyId } from "../../speech";
import { OpenAIKeyField } from "../OpenAIKeyField";
import { SettingsRow } from "../SettingsRow";
import { KeyLinks } from "./KeyLinks";
import { NeededNote } from "./NeededNote";

const PLACEHOLDER: Record<SpeechKeyId, string> = {
  openai: "sk-…",
  gemini: "AIza…",
  "google-cloud": "AIza…",
};

// The key the picked model bills: saved where `where` says and never read
// back. Missing, it says so and links to where one is made.
export function SpeechKeyRow({
  id,
  keyId,
  keyLabel,
  saved,
  where,
  scope,
  autoFocus,
  onSave,
  onClear,
}: {
  id?: string;
  keyId: SpeechKeyId;
  keyLabel: string;
  saved: boolean | null;
  where: string;
  // Who else uses the key: "Shared with Images & speech", "For videos only".
  scope?: string;
  autoFocus?: boolean;
  onSave: (key: string) => Promise<unknown>;
  onClear: () => Promise<unknown>;
}) {
  const description =
    saved === null ? (
      "Checking…"
    ) : saved ? (
      [`Saved ${where}`, scope].filter(Boolean).join(" · ")
    ) : (
      <NeededNote>{scope ?? `${keyLabel} bills this key`}</NeededNote>
    );

  return (
    <SettingsRow
      id={id}
      label={`${keyLabel} API key`}
      description={description}
      below={saved === false ? <KeyLinks keyId={keyId} /> : undefined}
    >
      <OpenAIKeyField
        saved={saved}
        autoFocus={autoFocus}
        placeholder={PLACEHOLDER[keyId]}
        label={`${keyLabel} API key`}
        onSave={onSave}
        onClear={onClear}
      />
    </SettingsRow>
  );
}
