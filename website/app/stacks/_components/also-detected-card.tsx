import { ArrowRight } from "lucide-react";
import { docsPath } from "@/lib/docs-path";
import { StackTile } from "./stack-tile";

export function AlsoDetectedCard({ name }: { name: string }) {
  return (
    <StackTile href={docsPath("detection")} name={name} logo={null}>
      <span className="mt-0.5 text-sm leading-normal text-gray-600 dark:text-gray-400">
        Gets a service too, without a page of its own.
      </span>
      <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-[13px] font-medium text-gray-900 dark:text-gray-200">
        How detection works
        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </span>
    </StackTile>
  );
}
