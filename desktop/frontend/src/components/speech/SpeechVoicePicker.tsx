import { voiceName, type SpeechVoice } from "../../speech";
import { AnchoredSelect } from "../ui/AnchoredSelect";

// A model's voices by name, with how each sounds (or that it's the
// provider's pick) beside it.
export function SpeechVoicePicker({
  voices,
  value,
  onChange,
}: {
  voices: SpeechVoice[];
  value: string;
  onChange: (voice: string) => void;
}) {
  const current = voices.find((v) => v.id === value) ?? voices[0];
  if (!current) return null;
  return (
    <AnchoredSelect
      value={current}
      options={voices}
      onChange={(v) => onChange(v.id)}
      label={voiceName}
      ariaLabel="Voice"
      panelWidth={240}
      triggerClassName="w-44"
      renderOption={(v) => (
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="truncate">{voiceName(v)}</span>
          {v.note && (
            <span
              className={`ml-auto shrink-0 text-[11px] ${v.note === "recommended" ? "text-[var(--accent-violet)]" : "text-[var(--text-muted)]"}`}
            >
              {v.note}
            </span>
          )}
        </span>
      )}
      renderValue={(v) => (
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left">
          <span className="truncate">{voiceName(v)}</span>
          {v.note && <span className="truncate text-[11px] text-[var(--text-muted)]">{v.note}</span>}
        </span>
      )}
    />
  );
}
