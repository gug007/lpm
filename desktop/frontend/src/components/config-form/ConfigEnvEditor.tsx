import { useState } from "react";
import { Plus } from "lucide-react";
import { ENV_PASTE_HINT, parseEnvLines, withPastedEnv } from "../../envPaste";
import { nameProblem } from "../../visualConfigYaml";
import { EnvValueField } from "../env-secret/EnvValueField";
import { TrashIcon } from "../icons";
import { ConfigField } from "./ConfigField";
import { ConfigNameNote } from "./ConfigNameNote";
import { ICON_ACTION_DANGER, TEXT_ACTION } from "../ui/buttons";
import { CONFIG_INPUT_SMALL } from "./configFormStyles";

interface ConfigEnvEditorProps {
  projectName: string;
  entries: [string, string][];
  onChange: (v: [string, string][]) => void;
}

export function ConfigEnvEditor({ projectName, entries, onChange }: ConfigEnvEditorProps) {
  const [added, setAdded] = useState<number | null>(null);
  const names = entries.map(([k]) => k);
  const add = () => {
    setAdded(entries.length);
    onChange([...entries, ["", ""]]);
  };
  const set = (i: number, entry: [string, string]) => {
    const next = [...entries] as [string, string][];
    next[i] = entry;
    onChange(next);
  };
  return (
    <ConfigField label="Environment variables">
      <div className="flex flex-col gap-1.5">
        {entries.map(([k, v], i) => (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex items-start gap-2">
              <input
                type="text"
                value={k}
                onChange={(e) => set(i, [e.target.value, v])}
                onPaste={(e) => {
                  const pasted = parseEnvLines(e.clipboardData.getData("text"));
                  if (pasted.length === 0) return;
                  e.preventDefault();
                  onChange(withPastedEnv(entries, i, pasted));
                }}
                placeholder="KEY"
                spellCheck={false}
                autoFocus={i === added}
                className={`${CONFIG_INPUT_SMALL} w-1/3 font-mono`}
              />
              <EnvValueField
                projectName={projectName}
                name={k}
                value={v}
                onChange={(next) => set(i, [k, next])}
                inputClassName={`${CONFIG_INPUT_SMALL} font-mono`}
              />
              <button
                type="button"
                onClick={() => onChange(entries.filter((_, j) => j !== i))}
                aria-label="Remove variable"
                className={ICON_ACTION_DANGER}
              >
                <TrashIcon size={13} />
              </button>
            </div>
            <ConfigNameNote problem={k || v ? nameProblem(names, i) : null} name={k} />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-x-2">
          <button type="button" onClick={add} className={`-ml-1.5 ${TEXT_ACTION}`}>
            <Plus size={13} strokeWidth={2} />
            Add variable
          </button>
          <span className="text-[11px] text-[var(--text-muted)]">{ENV_PASTE_HINT}</span>
        </div>
      </div>
    </ConfigField>
  );
}
