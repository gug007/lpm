import { CircleAlert } from "lucide-react";
import { configProblems } from "../../configProblems";
import { useAIPicker } from "../../hooks/useAIPicker";
import type { RepoConfigError } from "../../types";
import { BarButton } from "../BarButton";
import { ProjectBar } from "../ProjectBar";

interface RepoConfigErrorBarProps {
  problem: RepoConfigError;
  // Opens the Shared file: at the line the problem names, or asking AI for a fix.
  onOpen: (how: "line" | "fix") => void;
}

// A repo's .lpm.yml that doesn't load counts as empty, so what it holds is
// gone from the page; this says why.
export function RepoConfigErrorBar({ problem, onOpen }: RepoConfigErrorBarProps) {
  const aiAvailable = useAIPicker(true).anyAvailable;
  const line = configProblems(problem.error)[0]?.line;
  return (
    <ProjectBar role="status">
      <CircleAlert size={13} className="shrink-0 text-[var(--accent-red)]" />
      <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]" title={problem.error}>
        This repo's <span className="font-mono">.lpm.yml</span> doesn't load, so its{" "}
        {problem.actions ? "services and profiles" : "services and actions"} are missing.
      </span>
      {aiAvailable && <BarButton onClick={() => onOpen("fix")}>Fix with AI</BarButton>}
      <BarButton strong onClick={() => onOpen("line")}>
        {line ? `Go to line ${line}` : "Open the file"}
      </BarButton>
    </ProjectBar>
  );
}
