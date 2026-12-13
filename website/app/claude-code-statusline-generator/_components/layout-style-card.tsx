import type { ReactNode } from "react";

export function LayoutStyleCard({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-white/[0.02]">
      {children}
    </div>
  );
}
