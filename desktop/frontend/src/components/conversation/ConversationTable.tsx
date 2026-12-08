import type { ReactNode } from "react";

// An answer's table, a line under each row rather than a grid.
export function ConversationTable({ children }: { children?: ReactNode }) {
  return (
    <div className="my-3 overflow-x-auto">
      <table className="border-collapse text-[13px] [&_tbody_tr:last-child>td]:border-b-0">{children}</table>
    </div>
  );
}
