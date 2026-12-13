import { levelName, modelName, resolveNewTabPick } from "../../newTabPick";
import { aiEfforts, aiModels, type AICLI } from "../../types";
import { TalkPickMenu } from "./TalkPickMenu";
import { TALK_VALUE_MENU } from "./talkStyles";

interface TalkModelMenusProps {
  agent: string;
  model: string;
  effort: string;
  onPick: (patch: { model?: string; effort?: string }) => void;
}

// The model and effort level of a new agent, for an agent whose CLI offers models.
export function TalkModelMenus({ agent, model, effort, onPick }: TalkModelMenusProps) {
  const cli = agent as AICLI;
  const models = aiModels(cli);
  if (models.length === 0) return null;
  const efforts = aiEfforts(cli, model);
  return (
    <>
      <TalkPickMenu
        ariaLabel="Change the model"
        picks={models.map((m) => ({ id: m.value, label: m.label }))}
        picked={model}
        onPick={(value) => onPick({ model: value, effort: resolveNewTabPick(cli, { model: value, effort }).effort })}
        className={TALK_VALUE_MENU}
      >
        <span className="truncate">{modelName(cli, model)}</span>
      </TalkPickMenu>
      {efforts.length > 0 && (
        <TalkPickMenu
          ariaLabel="Change the effort level"
          picks={efforts.map((e) => ({ id: e.value, label: e.label }))}
          picked={effort}
          onPick={(value) => onPick({ effort: value })}
          className={TALK_VALUE_MENU}
        >
          <span className="truncate">{effort ? levelName(cli, model, effort) : "Default effort"}</span>
        </TalkPickMenu>
      )}
    </>
  );
}

// The model and level as a running plan shows them, "" for defaults.
export function talkModelText(agent: string, model: string, effort: string): string {
  const cli = agent as AICLI;
  return [model && modelName(cli, model), effort && levelName(cli, model, effort)].filter(Boolean).join(" · ");
}
