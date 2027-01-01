import { claudeItemsFor, type ClaudeVar } from "./claude-items";
import { SCRIPT_PATH } from "./claude-script";

const CWD = "__CWD__";
const inSeconds = (seconds: number) => `__IN_${seconds}__`;

const SAMPLE_FIELDS: Partial<Record<ClaudeVar, [string, unknown][]>> = {
  dir: [["workspace.current_dir", CWD]],
  model: [["model.display_name", "Opus"]],
  ctx: [["context_window.used_percentage", 42]],
  five: [["rate_limits.five_hour.used_percentage", 23]],
  week: [["rate_limits.seven_day.used_percentage", 41]],
  five_reset: [["rate_limits.five_hour.resets_at", inSeconds(8100)]],
  week_reset: [["rate_limits.seven_day.resets_at", inSeconds(273600)]],
  cost: [["cost.total_cost_usd", 1.42]],
  dur: [["cost.total_duration_ms", 2820000]],
  lines: [
    ["cost.total_lines_added", 156],
    ["cost.total_lines_removed", 23],
  ],
  effort: [["effort.level", "high"]],
  version: [["version", "2.1.90"]],
  pr: [["pr.number", 1234]],
};

function setPath(target: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split(".");
  let node = target;
  keys.slice(0, -1).forEach((key) => {
    node[key] = (node[key] as Record<string, unknown> | undefined) ?? {};
    node = node[key] as Record<string, unknown>;
  });
  node[keys[keys.length - 1]] = value;
}

export function buildTestCommand(items: string[]) {
  const needs = new Set(claudeItemsFor(items).flatMap((item) => item.needs));
  const sample: Record<string, unknown> = {};
  (Object.keys(SAMPLE_FIELDS) as ClaudeVar[])
    .filter((name) => needs.has(name))
    .forEach((name) => SAMPLE_FIELDS[name]?.forEach(([path, value]) => setPath(sample, path, value)));
  const json = JSON.stringify(sample)
    .replace(`"${CWD}"`, `"'"$PWD"'"`)
    .replace(/"__IN_(\d+)__"/g, (_, seconds) => `'"$(($(date +%s) + ${seconds}))"'`);
  return `echo '${json}' | ${SCRIPT_PATH}`;
}
