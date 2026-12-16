import type { ReactNode } from "react";

// The foot of an opened computer's details: its text actions in one line.
export function RowLinks({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-x-4 gap-y-1 py-2.5 text-[12px]">{children}</div>;
}
