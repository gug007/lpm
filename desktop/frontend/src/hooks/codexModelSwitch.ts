import {
  ARROW_DOWN,
  codexChangeBanners,
  codexCurrentPick,
  codexNewBanner,
  codexPickerView,
  findEffortRow,
  findModelRow,
  findMoreEffortsRow,
  modelLabel,
  moveKeys,
  selectedRow,
  type ModelPick,
  type PickerRow,
  type PickerView,
} from "../agentModelSwitch";
import { mergeAgentModelPick } from "../store/agentModelPicks";
import { sendTerminalInput } from "../terminal-io";
import { submitWhenFree, tellWhy, waitFor, type ModelSwitchRun } from "./modelSwitchRun";

// The ceilings are generous — a busy pane can be mid-animation — but bounded,
// because the fallback (close the picker, say so) is always better than hanging
// on a UI that moved on.
const PICKER_OPEN_MS = 6000;
const PICKER_STEP_MS = 2500;
const PICKER_CONFIRM_MS = 6000;
const PICKER_CLOSE_MS = 1200;
// One retry's worth of cursor walking: the first pass can be written into a
// redraw that eats it, a second pass almost never is.
const MOVE_ATTEMPTS = 2;

const ESCAPE = "\x1b";
const ENTER = "\r";

// Codex has no command form of the switch — only the "/model" picker, a model
// list followed by a reasoning-level list. lpm walks it the way a person would:
// open it, read the rows off the pane, step the cursor onto the row it wants,
// and confirm. Every step is verified against the pane rather than timed, and a
// step that never lands closes the picker and says why instead of leaving a
// half-driven menu on screen. True once Codex says it switched.
export async function applyCodex(run: ModelSwitchRun): Promise<boolean> {
  const { target, submit } = run;
  // A picker already on screen would swallow the "/model" text and confirm
  // whatever row its cursor sits on, so never type into one.
  if (codexPickerView(run.screen())) {
    tellWhy(run, "Close the picker open in this terminal first.");
    return false;
  }
  const bannersBefore = codexChangeBanners(run.screen());
  const opened = await submitWhenFree(run, "/model");
  if (opened !== "sent") {
    if (opened === "busy") tellWhy(run, "Couldn't reach Codex — the terminal is still busy.");
    return false;
  }

  const models = await waitForPicker(run, (v) => v.kind === "model", PICKER_OPEN_MS);
  if (!models) {
    await abort(run, "Couldn't open Codex's model picker — is it mid-turn?");
    return false;
  }

  // An effort-only pick still has to walk the model list, so it re-picks the row
  // Codex marks "(current)": the picker always asks for both.
  const found = await reveal(run, (rows) =>
    target.model ? findModelRow(rows, target.model) : (rows.find((r) => r.current) ?? null),
  );
  if (!found) {
    await abort(
      run,
      target.model
        ? `Codex's picker doesn't offer ${modelLabel("codex", target.model)} — start it with "codex -m ${target.model}".`
        : "Couldn't tell which model Codex is running.",
    );
    return false;
  }
  if (!(await choose(run, found))) {
    await abort(run, "Couldn't drive Codex's model picker.");
    return false;
  }

  const efforts = await waitForPicker(run, (v) => v.kind === "effort", PICKER_STEP_MS);
  if (!efforts) {
    await abort(run, "Codex didn't ask for a reasoning level.");
    return false;
  }

  if (target.effort) {
    if (!(await chooseEffort(run, efforts, target.effort))) return false;
  } else if (!(await send(run, ENTER))) {
    // A model-only pick takes the level Codex already highlights, which is that
    // model's own default.
    await abort(run, "Couldn't drive Codex's reasoning-level picker.");
    return false;
  }

  // Confirmed by a *new* banner, never by one that was already on screen: an
  // earlier switch in the same session leaves its own behind, and reading that
  // one would call a failed walk a success and leave the picker open. Failing
  // that, by the status line, which Codex only draws with the picker closed.
  const applied = await waitFor(() => {
    const shown = run.screen();
    if (codexPickerView(shown)) return null;
    const banner = codexNewBanner(bannersBefore, codexChangeBanners(shown));
    return [banner, codexCurrentPick(shown)].find((pick) => pick && reached(target, pick)) ?? null;
  }, PICKER_CONFIRM_MS);
  if (!applied) {
    await abort(run, "Codex didn't confirm the switch — check the terminal.");
    return false;
  }
  mergeAgentModelPick(run.terminalId, applied);
  return true;
}

function reached(target: ModelPick, pick: ModelPick): boolean {
  return (
    (!target.model || pick.model === target.model) &&
    (!target.effort || pick.effort === target.effort)
  );
}

// Pick a reasoning level, descending into Codex's "More reasoning…" row when the
// level lives on its second page (Max and Ultra do).
async function chooseEffort(run: ModelSwitchRun, view: PickerView, effort: string): Promise<boolean> {
  let row = findEffortRow(view.rows, effort);
  if (!row) {
    const more = findMoreEffortsRow(view.rows);
    if (!more || !(await choose(run, more))) {
      await abort(run, "Codex's picker doesn't offer that reasoning level.");
      return false;
    }
    const deeper = await waitForPicker(
      run,
      (v) => findEffortRow(v.rows, effort) !== null,
      PICKER_STEP_MS,
    );
    if (!deeper) {
      await abort(run, "Codex's picker doesn't offer that reasoning level.");
      return false;
    }
    row = findEffortRow(deeper.rows, effort);
  }
  if (!row || !(await choose(run, row))) {
    await abort(run, "Couldn't drive Codex's reasoning-level picker.");
    return false;
  }
  return true;
}

/** Find a row of the list on screen, scrolling through the part of it that
 *  doesn't fit: Codex shows 8 rows at most. The list wraps at its end, so
 *  stepping down alone passes every row. Null when none of them is the one. */
async function reveal(
  run: ModelSwitchRun,
  find: (rows: PickerRow[]) => PickerRow | null,
): Promise<PickerRow | null> {
  const seen = new Set<string>();
  for (;;) {
    const rows = shownRows(run);
    const found = find(rows);
    if (found) return found;
    const from = selectedRow(rows);
    if (!from || rows.every((r) => seen.has(r.label))) return null;
    for (const r of rows) seen.add(r.label);
    const ahead = rows.filter((r) => r.index >= from.index).map((r) => r.label);
    if (!(await send(run, ARROW_DOWN.repeat(ahead.length)))) return null;
    const passed = await waitFor(() => {
      const now = selectedRow(shownRows(run));
      return now && !ahead.includes(now.label) ? true : null;
    }, PICKER_STEP_MS);
    if (!passed) return null;
  }
}

/** Walk the cursor onto `target` and confirm it. False when the cursor never
 *  landed, which leaves the picker untouched for the caller to close. */
async function choose(run: ModelSwitchRun, target: PickerRow): Promise<boolean> {
  for (let attempt = 0; attempt < MOVE_ATTEMPTS; attempt++) {
    const rows = shownRows(run);
    const row = rows.find((r) => r.label === target.label);
    const keys = row ? moveKeys(rows, row) : null;
    if (keys === null) return false;
    if (keys === "") return send(run, ENTER);
    if (!(await send(run, keys))) return false;
    // Matched on the row's name, not its place: every page counts its rows from
    // 1, and a scrolled list can lose the numbers it is counted by.
    const landed = await waitFor(
      () => (selectedRow(shownRows(run))?.label === target.label ? true : null),
      PICKER_STEP_MS,
    );
    if (landed) return send(run, ENTER);
  }
  return false;
}

function shownRows(run: ModelSwitchRun): PickerRow[] {
  return codexPickerView(run.screen())?.rows ?? [];
}

// Back out of whatever is on screen — but only while a picker is actually up,
// and only once per picker that an Escape actually dismissed. A stray Escape
// into Codex's composer is its own gesture, so it is never sent blind, and a
// slow redraw is waited out rather than answered with a second one.
async function abort(run: ModelSwitchRun, message: string): Promise<void> {
  for (let i = 0; i < 3 && codexPickerView(run.screen()); i++) {
    if (!(await send(run, ESCAPE))) break;
    const closed = await waitFor(
      () => (codexPickerView(run.screen()) === null ? true : null),
      PICKER_CLOSE_MS,
    );
    // A picker that is still up after its Escape settled was a nested page; the
    // next pass backs out of the one behind it.
    if (closed) break;
  }
  tellWhy(run, message);
}

async function send(run: ModelSwitchRun, keys: string): Promise<boolean> {
  try {
    await sendTerminalInput(run.terminalId, keys);
    return true;
  } catch {
    return false;
  }
}

function waitForPicker(
  run: ModelSwitchRun,
  match: (view: PickerView) => boolean,
  timeout: number,
): Promise<PickerView | null> {
  return waitFor(() => {
    const view = codexPickerView(run.screen());
    return view && match(view) ? view : null;
  }, timeout);
}
