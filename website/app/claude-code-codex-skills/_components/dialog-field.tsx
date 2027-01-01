import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

export const BOX =
  "rounded-[9px] border border-[#333] bg-[#1b1b1b] px-3 py-[9px] text-[13px] leading-normal text-[#e5e5e5]";

export function DialogField({
  label,
  menu = false,
  children,
}: {
  label: string;
  menu?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-xs font-medium text-[#a3a3a3]">{label}</p>
      <div className={`flex items-center justify-between gap-3 ${BOX}`}>
        <div className="min-w-0">{children}</div>
        {menu && <ChevronDown className="h-4 w-4 shrink-0 text-[#8f8f8f]" />}
      </div>
    </div>
  );
}
