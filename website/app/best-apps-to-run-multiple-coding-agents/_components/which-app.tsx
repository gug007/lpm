import { QuickAnswer } from "@/components/vs/quick-answer";
import { SituationList } from "@/components/vs/situation-list";
import { SITUATIONS } from "./situations";

export default function WhichApp() {
  return (
    <QuickAnswer question="Which app should you pick?">
      <SituationList situations={SITUATIONS} />
    </QuickAnswer>
  );
}
