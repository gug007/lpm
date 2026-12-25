import { SquareSlash } from "lucide-react";
import { EmptyState } from "../ui/EmptyState";

// The right side of the Skills tab with no skill open. `none` when there are no
// skills at all yet.
export function SkillsEmpty({ none }: { none: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto">
      <EmptyState
        icon={<SquareSlash size={20} />}
        title={none ? "Save the prompts you send most" : "Pick a skill"}
        body={
          none
            ? "A skill is a prompt you run by typing /name in an agent's input, and every agent can use it. This project's skills travel with it in git; global ones work everywhere."
            : "Or press New. Drag a skill onto a folder to move it."
        }
      />
    </div>
  );
}
