import { AI_CLI_OPTIONS, aiModelLabel, aiModels } from "../../../types";
import { effortsFor } from "../../../agentModelOptions";
import { RowMenu } from "./RowMenu";
import { RowMenuItem } from "./RowMenuItem";
import { revealActive } from "./revealActive";
import { agentName } from "../../../agentHandoff";

export interface ModelPick {
  agent: string;
  model: string;
  effort: string;
}

const HEADER_CLASS =
  "px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]";

// Model and reasoning effort in one picker: the models grouped by agent, with
// the picked model's effort levels beside them. Picking a model keeps the menu
// open for its effort; picking an effort closes it. Default names the agent it
// stands for now, null while that isn't known. The agents in `missing` aren't on
// the computer that runs the job: they can still be picked, for one that will be.
export function RowModelSelect({
  agent,
  model,
  effort,
  defaultAgent,
  missing = [],
  onChange,
}: ModelPick & { defaultAgent: string | null; missing?: string[]; onChange: (pick: ModelPick) => void }) {
  const efforts = effortsFor(agent || (defaultAgent ?? ""), model);
  const defaultLabel = defaultAgent ? agentName(defaultAgent) : undefined;
  const picked = AI_CLI_OPTIONS.find((o) => o.value === agent);
  const modelLabel = picked
    ? model
      ? `${picked.label} · ${aiModelLabel(picked.value, model)}`
      : picked.label
    : model || agent || (defaultLabel ? `Default · ${defaultLabel}` : "Default");
  const effortLabel = effort ? efforts.find((e) => e.value === effort)?.label : undefined;

  const pickModel = (nextAgent: string, nextModel: string, close: () => void) => {
    const nextEfforts = effortsFor(nextAgent || (defaultAgent ?? ""), nextModel);
    onChange({
      agent: nextAgent,
      model: nextModel,
      effort: nextEfforts.some((e) => e.value === effort) ? effort : "",
    });
    if (nextEfforts.length === 0) close();
  };

  return (
    <RowMenu
      label={effortLabel ? `${modelLabel} · ${effortLabel}` : modelLabel}
      menuClassName="flex overflow-hidden"
    >
      {(close) => (
        <>
          {efforts.length > 0 && (
            <div className="flex w-36 flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--bg-secondary)]/40 p-1">
              <div className={HEADER_CLASS}>Effort</div>
              {efforts.map((e) => (
                <RowMenuItem
                  key={e.value || "default"}
                  label={e.label}
                  active={e.value === effort}
                  onClick={() => {
                    onChange({ agent, model, effort: e.value });
                    close();
                  }}
                />
              ))}
            </div>
          )}
          <div ref={revealActive} className="flex w-52 flex-col overflow-y-auto p-1">
            <RowMenuItem
              label="Default"
              detail={defaultLabel}
              active={agent === "" && model === ""}
              onClick={() => pickModel("", "", close)}
            />
            {AI_CLI_OPTIONS.map((cli) => (
              <div key={cli.value}>
                <div className={`${HEADER_CLASS} flex items-baseline justify-between gap-2`}>
                  {cli.label}
                  {missing.includes(cli.value) && (
                    <span className="text-[11px] font-medium normal-case tracking-normal text-[var(--accent-amber-text)]">
                      Not installed
                    </span>
                  )}
                </div>
                {(cli.models ? aiModels(cli.value) : [{ value: "", label: "Default" }]).map((m) => (
                  <RowMenuItem
                    key={m.value || "default"}
                    label={m.label}
                    active={agent === cli.value && model === m.value}
                    dim={missing.includes(cli.value)}
                    onClick={() => pickModel(cli.value, m.value, close)}
                  />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </RowMenu>
  );
}
