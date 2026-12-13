import type { ReactNode } from "react";
import { SCENARIOS, type ScenarioId } from "./preview-scenarios";

export function PreviewStack({
  active,
  views,
}: {
  active: ScenarioId;
  views: Record<ScenarioId, ReactNode>;
}) {
  return (
    <div className="grid">
      {SCENARIOS.map(({ id }) => (
        <div
          key={id}
          aria-hidden={id !== active}
          className={`col-start-1 row-start-1 self-end ${id === active ? "" : "invisible"}`}
        >
          {views[id]}
        </div>
      ))}
    </div>
  );
}
