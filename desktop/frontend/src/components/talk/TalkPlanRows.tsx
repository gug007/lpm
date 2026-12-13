import type { TalkPlan } from "../../talk/plan";
import { TalkAgentRows } from "./TalkAgentRows";
import { TalkSendRows } from "./TalkSendRows";
import { TalkStepRows } from "./TalkStepRows";
import { TalkTodoRows } from "./TalkTodoRows";

interface TalkPlanRowsProps {
  plan: TalkPlan;
  // A "parts" plan's part these rows show; none for a plan of one.
  part?: number;
  candidates: string[];
  onPicked: () => void;
}

// One plan's rows, for its kind.
export function TalkPlanRows({ plan, part, candidates, onPicked }: TalkPlanRowsProps) {
  if (plan.kind === "todo") return <TalkTodoRows plan={plan} part={part} candidates={candidates} onPicked={onPicked} />;
  if (plan.kind === "steps") return <TalkStepRows plan={plan} part={part} onPicked={onPicked} />;
  if (plan.kind === "send") return <TalkSendRows plan={plan} part={part} onPicked={onPicked} />;
  return <TalkAgentRows plan={plan} part={part} candidates={candidates} onPicked={onPicked} />;
}
