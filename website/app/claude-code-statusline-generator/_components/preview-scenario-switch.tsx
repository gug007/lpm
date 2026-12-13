"use client";

import { OptionSwitch } from "./option-switch";
import { setScenario, useScenario } from "./preview-scenario-store";
import { SCENARIOS } from "./preview-scenarios";

const OPTIONS = SCENARIOS.map((scenario) => ({ id: scenario.id, label: scenario.label }));

export function PreviewScenarioSwitch() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Live preview</p>
      <OptionSwitch
        label="Sample session"
        value={useScenario()}
        options={OPTIONS}
        onChange={setScenario}
        segmented
        className="max-sm:w-full"
        itemClassName="whitespace-nowrap text-xs! max-sm:flex-1"
      />
    </div>
  );
}
