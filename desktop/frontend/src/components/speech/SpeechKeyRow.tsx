import { useState } from "react";
import type { KeySaved } from "../../generate";
import type { SpeechKeyId } from "../../speech";
import { KeyNote, type KeyOutcome } from "../KeyNote";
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
  removal,
}: {
  id?: string;
  keyId: SpeechKeyId;
  keyLabel: string;
  saved: boolean | null;
  where: string;
  // Who else uses the key: "Shared with Images & speech", "For videos only".
  scope?: string;
  autoFocus?: boolean;
  onSave: (key: string) => Promise<KeySaved | null>;
  onClear: () => Promise<unknown>;
  /** What stops working without the key. */
  removal: string;
}) {
  const [note, setNote] = useState<KeyOutcome | null>(null);
  const description =
    note ? (
      <KeyNote note={note} />
    ) : saved === null ? (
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
        who={keyLabel}
        note={note}
        onNote={setNote}
        onSave={onSave}
        onClear={onClear}
        removal={removal}
      />
    </SettingsRow>
  );
}
