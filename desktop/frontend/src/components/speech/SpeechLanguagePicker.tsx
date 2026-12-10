import { languageName } from "../../speech";
import { AnchoredSelect } from "../ui/AnchoredSelect";

// The languages a Google Cloud voice family speaks, by name; typing a letter
// jumps to it.
export function SpeechLanguagePicker({
  languages,
  value,
  onChange,
}: {
  languages: string[];
  value: string;
  onChange: (language: string) => void;
}) {
  return (
    <AnchoredSelect
      value={value}
      options={languages.includes(value) ? languages : [value, ...languages]}
      onChange={onChange}
      label={languageName}
      ariaLabel="Language"
      panelWidth={260}
      triggerClassName="w-56"
      renderOption={(code) => (
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="truncate">{languageName(code)}</span>
          <span className="ml-auto shrink-0 font-mono text-[10.5px] text-[var(--text-muted)]">{code}</span>
        </span>
      )}
    />
  );
}
