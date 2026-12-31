import type { MacUpdateAnswer, MacUpdateQuestion } from "../peer/useMacUpdateLine";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { UpdateImpactDialog } from "./UpdateImpactDialog";

interface MacUpdateQuestionDialogProps {
  name: string;
  question: MacUpdateQuestion | null;
  onAnswer: (answer: MacUpdateAnswer) => void;
}

/** Asked before updating another computer: what the restart would stop there,
 *  or, when its lpm is too old to say, just that it restarts. */
export function MacUpdateQuestionDialog({ name, question, onAnswer }: MacUpdateQuestionDialogProps) {
  const cancel = () => onAnswer("cancel");
  const now = () => onAnswer("now");
  if (question && !question.impact) {
    return (
      <ConfirmDialog
        open
        title={`Update lpm on ${name}?`}
        body={`lpm restarts on ${name}. Its version there can't say what that would stop, so check first that nothing is in the middle of work.`}
        confirmLabel="Update now"
        onCancel={cancel}
        onConfirm={now}
      />
    );
  }
  return (
    <UpdateImpactDialog
      review={question?.impact ? { impact: question.impact, canSchedule: true, computer: name } : null}
      onCancel={cancel}
      onNow={now}
      onWait={() => onAnswer("wait")}
    />
  );
}
