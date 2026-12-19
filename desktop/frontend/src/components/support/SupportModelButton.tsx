import { createPortal } from "react-dom";
import { launchEfforts } from "../../agentLaunchModel";
import { switchEffortUnion, switchModelsWith, type SwitchableCLI } from "../../agentModelSwitch";
import { useAgentModelCatalog } from "../../hooks/useAgentModelCatalog";
import { useAgentModelMenuKeys } from "../../hooks/useAgentModelMenuKeys";
import { useModelMenu } from "../../hooks/useModelMenu";
import { recentModels, splitModels } from "../../modelSwitchRecents";
import type { SupportAgent } from "../../support/useSupportAgent";
import { aiModelLabel, aiModels } from "../../types";
import { ComposerModelTrigger } from "../ComposerModelTrigger";
import { SupportModelPanel } from "./SupportModelPanel";

// The model and level the support chat's agent starts with, in the terminal
// composer's own menu. Nothing runs yet, so a pick counts at once.
export function SupportModelButton({
  cli,
  agent,
  disabled,
}: {
  cli: SwitchableCLI;
  agent: SupportAgent;
  disabled?: boolean;
}) {
  const { model, effort, saved, pick } = agent;
  const menu = useModelMenu(model);
  const { open, close, order, rowId, keepEditorFocus } = menu;
  useAgentModelCatalog();

  const listed = [...order.top, ...order.rest];
  const levels = switchEffortUnion(cli, listed, launchEfforts);
  const offered = launchEfforts(cli, model);
  const allowed = new Set(offered.map((l) => l.value));

  const pickModel = (value: string) => {
    pick({ model: value });
    menu.reveal(value);
  };
  const pickLevel = (value: string) => pick({ effort: value });

  useAgentModelMenuKeys({
    open,
    models: listed.map((m) => m.value),
    levels: levels.filter((l) => allowed.has(l.value)).map((l) => l.value),
    model,
    effort,
    used: menu.used,
    moveModel: pickModel,
    moveLevel: pickLevel,
    commit: close,
    close,
  });

  const toggle = () => {
    if (open) return close();
    const own = aiModels(cli).filter((m) => !m.value);
    const { top, rest } = splitModels(switchModelsWith(cli, "", model), model, recentModels(cli));
    menu.show({ top: [...own, ...top], rest });
  };

  return (
    <div ref={menu.triggerRef} className="min-w-0">
      <ComposerModelTrigger
        model={model ? aiModelLabel(cli, model) : "Default"}
        effort={(effort && offered.find((l) => l.value === effort)?.label) || ""}
        open={open}
        disabled={disabled}
        onMouseDown={keepEditorFocus}
        onClick={toggle}
      />
      {open &&
        menu.style &&
        createPortal(
          <SupportModelPanel
            ref={menu.panelRef}
            style={menu.style}
            rowId={rowId}
            cli={cli}
            model={model}
            effort={effort}
            savedModel={saved.cli === cli ? saved.model : null}
            top={order.top}
            rest={order.rest}
            showMore={menu.showMore}
            levels={levels}
            allowed={allowed}
            onMouseDown={keepEditorFocus}
            onShowMore={menu.unfold}
            onSelectModel={(value) => {
              menu.used.current = true;
              pickModel(value);
            }}
            onChooseLevel={(value) => {
              pickLevel(value);
              close();
            }}
          />,
          document.body,
        )}
    </div>
  );
}
