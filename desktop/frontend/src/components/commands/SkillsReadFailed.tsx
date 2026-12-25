import { peerSlugOf } from "../../peer/markers";
import { useMachineBack } from "../../peer/useMachineBack";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";
import { skillsFailure } from "./skillsFailure";

interface SkillsReadFailedProps {
  projectName: string;
  message: string;
  onRetry: () => void;
}

// The Skills tab when its skills couldn't be read: why, and another go at it.
export function SkillsReadFailed({ projectName, message, onRetry }: SkillsReadFailedProps) {
  const { name, ready } = useMachineBack(peerSlugOf(projectName), onRetry);
  const reason = ready ? skillsFailure(message, name) : "";

  return (
    <div role="alert" className="flex h-full items-center justify-center bg-[var(--bg-primary)]">
      <EmptyState title="Couldn't read the skills" body={reason}>
        <button type="button" onClick={onRetry} className={`${BTN_SECONDARY_SM} mt-3 bg-[var(--bg-secondary)]`}>
          Try again
        </button>
      </EmptyState>
    </div>
  );
}
