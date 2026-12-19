import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Cpu, Loader2 } from "lucide-react";
import {
  effortLabel,
  modelLabel,
  switchEffortUnion,
  switchEfforts,
  switchModelsWith,
  type ModelPick,
  type SwitchableCLI,
} from "../agentModelSwitch";
import { menuCommit } from "../agentModelMenu";
import { recentModels, rememberModel, splitModels } from "../modelSwitchRecents";
import { useAgentModelMenuKeys } from "../hooks/useAgentModelMenuKeys";
import { useAgentModelCatalog } from "../hooks/useAgentModelCatalog";
import { useModelMenu } from "../hooks/useModelMenu";
import type { ComposerToolPresentation } from "../composerTools";
import { ComposerModelPanel } from "./ComposerModelPanel";
import { ComposerModelTrigger } from "./ComposerModelTrigger";
import { ContextMenuItem } from "./ui/ContextMenuItem";

export interface ComposerModelButtonProps {
  // Which agent runs in the target terminal — it decides both the model list and
  // how a pick is delivered.
  cli: SwitchableCLI;
  // What lpm last saw the session running. Either half may be empty when that
  // half was never observed, which just leaves its rows unchecked.
  pick: ModelPick;
  // The running model's full name when the session reported one ("Fable 5.2");
  // empty falls back to the pick's own label.
  name?: string;
  // True while a switch is in flight; the trigger locks so two can't interleave.
  applying: boolean;
  // Re-read the running model from the pane and hand the reading back, so the
  // menu can open on what is running. The `pick` prop is a render too old to
  // carry a reading taken in this same click.
  onOpen: () => ModelPick;
  onPick: (want: Partial<ModelPick>) => void;
  // The computer the agent runs on ("" for this one): the menu offers the
  // models its CLI lists.
  machine?: string;
}

// Footer control that re-points the running agent at another model or reasoning
// level, from one panel: a model is picked from the list, then its level from
// the row beneath it.
export function ComposerModelButton({
  cli,
  pick,
  name = "",
  applying,
  onOpen,
  onPick,
  machine = "",
  variant = "button",
  onOpenChange,
}: ComposerModelButtonProps & ComposerToolPresentation) {
  // The model the level row belongs to and the level picked for it. Nothing is
  // applied until a level is clicked or the pick is committed.
  const [cursorModel, setCursorModel] = useState("");
  const [cursorEffort, setCursorEffort] = useState("");
  // The button sits at the composer's right edge beside Send, so the panel
  // hangs off its right edge; as a row in the More menu it hangs off the left.
  const menu = useModelMenu(cursorModel, variant === "row" ? "left" : "right");
  const { open, order, close, reveal, rowId, keepEditorFocus } = menu;
  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  const catalog = useAgentModelCatalog();
  const listed = useMemo(() => [...order.top, ...order.rest], [order]);
  const modelValues = useMemo(() => listed.map((m) => m.value), [listed]);
  // Every level any listed model offers. The row renders the union and greys
  // out what the cursor's model can't take, so it keeps one shape as the cursor
  // moves and shows *why* a level is missing: Haiku's Ultracode is visibly
  // unavailable rather than quietly absent.
  const levelRows = useMemo(
    () => switchEffortUnion(cli, listed),
    // The catalog can change a listed model's levels without changing the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cli, listed, catalog],
  );
  const allowed = useMemo(
    () => new Set(switchEfforts(cli, cursorModel).map((e) => e.value)),
    [cli, cursorModel],
  );
  const levelValues = useMemo(
    () => levelRows.filter((x) => allowed.has(x.value)).map((x) => x.value),
    [levelRows, allowed],
  );
  // A level carried across models can be one the new model doesn't offer; read
  // through this and it highlights nothing and commits nothing.
  const effortCursor = allowed.has(cursorEffort) ? cursorEffort : "";

  const choose = useCallback(
    (want: Partial<ModelPick> | null) => {
      close();
      if (!want) return;
      if (want.model) rememberModel(cli, want.model);
      onPick(want);
    },
    [cli, onPick, close],
  );

  // Onto the running model, the cursor takes the level it runs at; onto
  // another, it carries the level picked so far.
  const pointAt = useCallback(
    (model: string) => {
      setCursorModel(model);
      if (model === pick.model && pick.effort) setCursorEffort(pick.effort);
      reveal(model);
    },
    [pick.model, pick.effort, reveal],
  );
  // A click inside counts as using the menu, so Enter then commits what it shows.
  const selectModel = (model: string) => {
    menu.used.current = true;
    if (switchEfforts(cli, model).length === 0) choose(menuCommit({ model, effort: "" }, pick));
    else pointAt(model);
  };
  const chooseLevel = (effort: string) => choose(menuCommit({ model: cursorModel, effort }, pick));
  const commit = useCallback(
    () => choose(menuCommit({ model: cursorModel, effort: effortCursor }, pick)),
    [choose, cursorModel, effortCursor, pick],
  );

  useAgentModelMenuKeys({
    open,
    models: modelValues,
    levels: levelValues,
    model: cursorModel,
    effort: effortCursor,
    used: menu.used,
    moveModel: pointAt,
    moveLevel: setCursorEffort,
    commit,
    close,
  });

  const toggle = () => {
    if (open) return close();
    // Seed from the reading onOpen just took, not from `pick` — that prop is
    // this render's, one behind the store write onOpen makes.
    const now = onOpen();
    const models = switchModelsWith(cli, machine, now.model, now.model === pick.model ? name : "");
    setCursorModel(now.model || models[0]?.value || "");
    setCursorEffort(now.effort);
    menu.show(splitModels(models, now.model, recentModels(cli)));
  };

  const modelText = pick.model ? name || modelLabel(cli, pick.model) : "";
  const effortText = pick.effort ? effortLabel(cli, pick.model, pick.effort) : "";
  const summary = [modelText, effortText].filter(Boolean).join(" · ");

  return (
    <div ref={menu.triggerRef} className={variant === "row" ? "min-w-0 flex-1" : "min-w-0"}>
      {variant === "row" ? (
        <ContextMenuItem
          label="Model"
          description={summary || "Not reported yet"}
          icon={<Cpu size={13} strokeWidth={1.75} />}
          trailing={applying ? <Loader2 size={12} className="animate-spin" /> : undefined}
          expanded={open}
          onMouseDown={keepEditorFocus}
          onClick={toggle}
          disabled={applying}
        />
      ) : (
        <ComposerModelTrigger
          model={modelText}
          effort={effortText}
          open={open}
          applying={applying}
          onMouseDown={keepEditorFocus}
          onClick={toggle}
        />
      )}

      {open &&
        menu.style &&
        createPortal(
          <ComposerModelPanel
            ref={menu.panelRef}
            style={menu.style}
            rowId={rowId}
            cli={cli}
            pick={pick}
            name={name}
            model={cursorModel}
            effort={effortCursor}
            top={order.top}
            rest={order.rest}
            showMore={menu.showMore}
            levels={levelRows}
            allowed={allowed}
            onMouseDown={keepEditorFocus}
            onShowMore={menu.unfold}
            onSelectModel={selectModel}
            onChooseLevel={chooseLevel}
            onCommit={commit}
          />,
          document.body,
        )}
    </div>
  );
}
