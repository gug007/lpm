import { QuickAnswer } from "@/components/vs/quick-answer";
import { SituationList } from "@/components/vs/situation-list";
import { SITUATIONS } from "./situations";

export default function WhichTerminal() {
  return (
    <QuickAnswer question="Which one should you pick?">
      <SituationList situations={SITUATIONS} />
    </QuickAnswer>
  );
}
