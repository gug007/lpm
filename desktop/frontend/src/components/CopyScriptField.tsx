import type { CopyScript } from "../copyScripts";
import { ShellCommandInput } from "./ShellCommandInput";
import { HELPER_TEXT } from "./ui/fields";

interface CopyScriptFieldProps {
  title: string;
  hint: string;
  placeholder: string;
  script: CopyScript;
  value: string;
  onChange: (value: string) => void;
}

export function CopyScriptField({ title, hint, placeholder, script, value, onChange }: CopyScriptFieldProps) {
  const fromRepo = script.repo !== "" && value.trim() === script.repo;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-[var(--text-primary)]">{title}</span>
        {fromRepo && (
          <span className="text-[12px] text-[var(--text-muted)]">
            From <span className="font-mono">.lpm.yml</span>
          </span>
        )}
        {script.repo !== "" && !fromRepo && (
          <button
            type="button"
            onClick={() => onChange(script.repo)}
            className="text-[12px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            Use the one in <span className="font-mono">.lpm.yml</span>
          </button>
        )}
      </div>
      <p className={`mb-1.5 ${HELPER_TEXT}`}>{hint}</p>
      <ShellCommandInput value={value} onChange={onChange} placeholder={placeholder} ariaLabel={title} />
    </div>
  );
}
