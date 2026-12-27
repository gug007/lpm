import { useContext, useRef, type ReactNode } from "react";
import type { ExtraProps } from "react-markdown";
import { ConversationTableCopy } from "./ConversationTableCopy";
import { TableContext } from "./tableContext";

// An answer's table, a line under each row rather than a grid. In the column,
// one that doesn't fit goes on into the empty margin on its right
// (`TABLE_ROOM`) before its cells wrap or it scrolls.
export function ConversationTable({ children, node }: { children?: ReactNode } & ExtraProps) {
  const table = useRef<HTMLTableElement>(null);
  const { room } = useContext(TableContext);
  return (
    <div className="group/table relative my-3 mr-[calc(-1*var(--table-room,0px))] w-fit max-w-[calc(100%+var(--table-room,0px))]">
      <div className="overflow-x-auto">
        <table ref={table} className="border-collapse text-[13px] [&_tbody_tr:last-child>td]:border-b-0">
          {children}
        </table>
      </div>
      <ConversationTableCopy table={table} node={node} beside={room} />
    </div>
  );
}
