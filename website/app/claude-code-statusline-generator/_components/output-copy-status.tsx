import type { ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { COPY_FAILED_MESSAGE, type CopyState } from "@/lib/use-copy";

// What a copy came to, or the children until there is one.
export function OutputCopyStatus({
  state,
  copied,
  children,
}: {
  state: CopyState;
  copied: string;
  children: ReactNode;
}) {
  if (state === "idle") return children;
  if (state === "failed") {
    return <p className="text-amber-800 dark:text-amber-200">{COPY_FAILED_MESSAGE}</p>;
  }
  return (
    <p
      aria-hidden
      className="flex items-start gap-1.5 font-medium text-emerald-700 dark:text-emerald-300"
    >
      <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      {copied}
    </p>
  );
}
