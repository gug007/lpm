import type { MouseEvent } from "react";
import {
  modelLabel,
  switchEffortUnion,
  switchEfforts,
  switchModels,
  ULTRACODE,
  ULTRACODE_OFF,
  type ModelPick,
} from "../agentModelSwitch";
import type { SessionRun } from "../hooks/useSessionRuns";
import { ComposerLevelSection } from "./ComposerLevelSection";
import { ComposerModelCaption as Caption } from "./ComposerModelCaption";
import { ComposerModelList } from "./ComposerModelList";
import { ComposerModelMenuRow as Row } from "./ComposerModelMenuRow";

const keepFocus = (e: MouseEvent) => e.preventDefault();

/** What to change: a model and a level, and Ultracode apart from them. */
export interface SessionPick {
  pick: ModelPick;
  ultracode: string;
}

// The model that keeps Ultracode from being turned on: the picked one, or one the
// sessions keep. "" when none does.
function modelWithout({ pick }: SessionPick, runs: SessionRun[]): string {
  const models = pick.model ? [pick.model] : runs.map((r) => r.model);
  return models.find((m) => m && !switchEfforts("claude", m).some((l) => l.value === ULTRACODE.value)) ?? "";
}

/** The Ultracode change to send. It stays picked while a model without Ultracode is
 *  only being looked at, and isn't sent: sessions that keep such a model can only
 *  turn it off. */
export function ultracodeToSend(chosen: SessionPick, runs: SessionRun[]): string {
  const blocked = modelWithout(chosen, runs) && (chosen.pick.model || chosen.ultracode === ULTRACODE.value);
  return blocked ? "" : chosen.ultracode;
}

function ultracodeNote(wanted: string, on: number, of: number, without: string): string {
  if (wanted === ULTRACODE.value) return "Turns on in every ticked session";
  if (wanted === ULTRACODE_OFF) return "Turns off in every ticked session";
  if (on > 0 && on < of) return `On in ${on} of ${of} ticked sessions`;
  if (without && on === 0) return `Not available on ${modelLabel("claude", without)}`;
  return "Dynamic workflows on every task, at any level";
}

// What every session has in common, or "" where they differ.
function shared(values: string[]): string {
  return values.length > 0 && values.every((v) => v === values[0]) ? values[0] : "";
}

/** The composer's model menu for many sessions at once. It shows the model, the
 *  level and Ultracode the ticked sessions share. Its first row keeps the model
 *  each one runs. */
export function SessionModelPicker({
  machine,
  chosen,
  runs,
  onChange,
}: {
  machine: string;
  chosen: SessionPick;
  // What the ticked sessions run now.
  runs: SessionRun[];
  onChange: (chosen: SessionPick) => void;
}) {
  const { pick } = chosen;
  const ultracode = ultracodeToSend(chosen, runs);
  const without = modelWithout(chosen, runs);
  const models = [{ value: "", label: "Keep each session's model" }, ...switchModels("claude", machine)];
  const levels = switchEffortUnion("claude", models);
  const levelsOf = (model: string) => (model ? switchEfforts("claude", model) : levels).map((l) => l.value);
  const model = shared(runs.map((r) => r.model));
  const level = shared(runs.map((r) => r.level));
  const mixed = new Set(runs.map((r) => r.level).filter(Boolean)).size > 1;
  const on = pick.model && without ? 0 : runs.filter((r) => r.ultracode).length;
  const allOn = on > 0 && on === runs.length;
  const allowed = levelsOf(pick.model || model).filter((l) => l !== ULTRACODE.value);
  if (!without || on > 0) allowed.push(ULTRACODE.value);

  const chooseModel = (value: string) => onChange({ ...chosen, pick: { ...pick, model: value } });
  // The level shown can still be sent: one typed in a terminal may not have
  // reached this window yet.
  const chooseLevel = (value: string) =>
    onChange({ ...chosen, pick: { ...pick, effort: value === pick.effort && value !== level ? "" : value } });
  const chooseUltracode = (wanted: string) => {
    if (without) return onChange({ ...chosen, ultracode: ultracode ? "" : ULTRACODE_OFF });
    const already = wanted === ULTRACODE_OFF ? on === 0 : allOn;
    onChange({ ...chosen, ultracode: already ? "" : wanted });
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border)]">
      <Caption label="Model" trailing="Claude Code" />
      <ComposerModelList
        top={models}
        rest={[]}
        showMore={false}
        onMouseDown={keepFocus}
        onShowMore={() => {}}
        renderRow={(m) => (
          <Row
            key={m.value}
            id={`session-model-${m.value || "keep"}`}
            label={m.label}
            cursor={pick.model === m.value}
            running={m.value !== "" && m.value === model}
            onMouseDown={keepFocus}
            onClick={() => chooseModel(m.value)}
          />
        )}
      />
      <ComposerLevelSection
        idPrefix="session-effort"
        cli="claude"
        modelName={
          models.find((m) => m.value && m.value === pick.model)?.label ??
          (mixed ? "sessions on different levels" : "every ticked session")
        }
        levels={levels}
        allowed={new Set(allowed)}
        effort={pick.effort || level}
        running={pick.effort ? null : level || null}
        modeOn={ultracode ? ultracode === ULTRACODE.value : allOn}
        modeNote={ultracodeNote(ultracode, on, runs.length, without)}
        onMouseDown={keepFocus}
        onChoose={(value) =>
          // The switch turned off comes as "" while a new level is picked.
          !value || value === ULTRACODE.value || value === ULTRACODE_OFF
            ? chooseUltracode(value || ULTRACODE_OFF)
            : chooseLevel(value)
        }
      />
    </div>
  );
}
