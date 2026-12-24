import { create } from "zustand";
import {
  BOARD_GROUPS,
  clampPreviewRows,
  type BoardGroup,
  type BoardPreviewKind,
  type BoardScope,
  type BoardSort,
} from "../boardModel";
import { FOLDABLE_COLUMNS, type BoardColumn, type BoardLayout } from "../boardLanes";
import { readLocalJson, writeLocalJson } from "../localJson";

interface BoardPrefs {
  scope: BoardScope;
  layout: BoardLayout;
  sort: BoardSort;
  /** Groups whose cards hide their chat preview. */
  hidden: BoardGroup[];
  /** How many lines tall a preview is. */
  rows: number;
  kind: BoardPreviewKind;
  /** Columns folded to a strip. */
  folded: BoardColumn[];
}

/** The card whose chat is open over the board, as the project view itself. */
interface BoardChat {
  key: string;
  project: string;
  terminalId: string | null;
}

interface BoardStore extends BoardPrefs {
  /** The project selected when the board opened. Opening a card's chat selects
   *  that card's project, so the board keeps its own note of where it began. */
  home: string | null;
  chat: BoardChat | null;
  /** A card's own preview choice, over its group's, until the groups change. */
  overrides: Record<string, boolean>;
  setScope: (scope: BoardScope) => void;
  setLayout: (layout: BoardLayout) => void;
  setSort: (sort: BoardSort) => void;
  setRows: (rows: number) => void;
  setKind: (kind: BoardPreviewKind) => void;
  toggleFold: (column: BoardColumn) => void;
  /** Which groups hide their preview; every card's own choice goes with it. */
  setHidden: (hidden: BoardGroup[]) => void;
  setPreview: (key: string, shown: boolean) => void;
  setHome: (home: string | null) => void;
  openChat: (chat: BoardChat) => void;
  closeChat: () => void;
}

const KEY = "lpm-board";
// Saves carry it from when all projects, waiting agents first, became the
// default. A save from before holds the old scope and order, picked or not.
const VERSION = 3;
const isCurrent = (v: unknown) => typeof v === "number" && v >= VERSION;
const DEFAULTS: BoardPrefs = {
  scope: "all",
  layout: "grid",
  sort: "status",
  hidden: [],
  rows: 8,
  kind: "chat",
  folded: [],
};

// How the height was kept through 0.7.85, by name.
const NAMED_ROWS: Record<string, number> = { small: 5, medium: 8, large: 15 };

function readRows(rows: unknown, size: unknown): number {
  if (typeof rows === "number" && Number.isFinite(rows)) return clampPreviewRows(rows);
  return NAMED_ROWS[String(size)] ?? DEFAULTS.rows;
}

function readPrefs(): BoardPrefs {
  return readLocalJson(
    KEY,
    (value) => {
      const v = value as (Partial<BoardPrefs> & { size?: unknown; version?: unknown }) | null;
      if (!v || typeof v !== "object") return undefined;
      const current = isCurrent(v.version);
      return {
        scope: current && v.scope === "project" ? "project" : "all",
        layout: v.layout === "lanes" ? "lanes" : "grid",
        sort: current && v.sort === "manual" ? "manual" : "status",
        hidden: Array.isArray(v.hidden) ? BOARD_GROUPS.filter((g) => v.hidden?.includes(g)) : [],
        rows: readRows(v.rows, v.size),
        kind: v.kind === "terminal" ? "terminal" : "chat",
        folded: Array.isArray(v.folded) ? FOLDABLE_COLUMNS.filter((column) => v.folded?.includes(column)) : [],
      };
    },
    DEFAULTS,
  );
}

export const useBoard = create<BoardStore>((set, get) => {
  const keep = (prefs: Partial<BoardPrefs>, also: Partial<BoardStore> = {}) => {
    set({ ...prefs, ...also });
    const { scope, layout, sort, hidden, rows, kind, folded } = get();
    writeLocalJson(KEY, { version: VERSION, scope, layout, sort, hidden, rows, kind, folded });
  };
  return {
    ...readPrefs(),
    home: null,
    chat: null,
    overrides: {},
    setScope: (scope) => keep({ scope }),
    setLayout: (layout) => keep({ layout }),
    setSort: (sort) => keep({ sort }),
    setRows: (rows) => keep({ rows: clampPreviewRows(rows) }),
    setKind: (kind) => keep({ kind }),
    toggleFold: (column) => {
      const { folded } = get();
      keep({ folded: FOLDABLE_COLUMNS.filter((c) => folded.includes(c) !== (c === column)) });
    },
    setHidden: (hidden) => keep({ hidden }, { overrides: {} }),
    setPreview: (key, shown) => set((s) => ({ overrides: { ...s.overrides, [key]: shown } })),
    setHome: (home) => set({ home }),
    openChat: (chat) => set({ chat }),
    closeChat: () => set({ chat: null }),
  };
});
