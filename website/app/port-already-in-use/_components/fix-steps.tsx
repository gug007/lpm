import { CommandBlock } from "@/components/command-block";
import type { Step } from "./fix-data";

export default function FixSteps({ steps, className }: { steps: Step[]; className: string }) {
  return (
    <ol className={className}>
      {steps.map(({ label, command }, i) => (
        <li key={label}>
          <p className="mb-1.5 text-sm text-gray-600 dark:text-gray-400">
            {i + 1}. {label}
          </p>
          <CommandBlock>{command}</CommandBlock>
        </li>
      ))}
    </ol>
  );
}
