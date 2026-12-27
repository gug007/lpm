import { GitPullRequest } from "lucide-react";
import type { main } from "../../bridge/models";
import { useCanCreatePr } from "../hooks/useCanCreatePr";
import { FOOTER_PILL_CLASS } from "./footerPill";

interface BranchCreatePrProps {
  projectPath: string;
  status: main.GitStatus | null;
  active: boolean;
  onCreate: () => void;
}

/** In the footer where a branch's pull request sits, while it has none: the
 *  way to make one. */
export function BranchCreatePr({ projectPath, status, active, onCreate }: BranchCreatePrProps) {
  const words = useCanCreatePr(projectPath, status, active);
  if (!words) return null;
  return (
    <button
      type="button"
      onClick={onCreate}
      title={`Create a ${words.noun} for ${status?.branch}`}
      className={`${FOOTER_PILL_CLASS} rounded-md`}
    >
      <GitPullRequest size={12} />
      Create {words.short}
    </button>
  );
}
