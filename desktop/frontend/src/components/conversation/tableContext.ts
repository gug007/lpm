import { createContext } from "react";

export interface TableHome {
  /** The Markdown the table is written in. */
  source: string;
  /** In the conversation's column, whose margin has room beside a table. */
  room: boolean;
}

export const TableContext = createContext<TableHome>({ source: "", room: false });
