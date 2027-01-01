import type { ReactNode } from "react";
import { FileText } from "lucide-react";

export function CodeBlockHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-gray-100 bg-gray-50/80 px-4 py-2.5 dark:border-gray-800 dark:bg-gray-900/80">
      <FileText className="h-3.5 w-3.5 text-gray-500 dark:text-gray-400" aria-hidden />
      <span className="font-mono text-xs text-gray-500 dark:text-gray-400">{title}</span>
      {children}
    </div>
  );
}
