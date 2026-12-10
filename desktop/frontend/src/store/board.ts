import { create } from "zustand";
import {
  BOARD_GROUPS,
  PREVIEW_SIZES,
  type BoardGroup,
  type BoardPreviewKind,
  type BoardPreviewSize,
  type BoardScope,
  type BoardSort,
} from "../boardModel";
import { readLocalJson, writeLocalJson } from "../localJson";

interface BoardPrefs {
  scope: BoardScope;
  sort: BoardSort;
  /** Groups whose cards hide their chat preview. */
  hidden: BoardGroup[];
  size: BoardPreviewSize;
  kind: BoardPreviewKind;
}

/** The card whose chat is open over the board, as the project view itself. */
interface BoardChat {
  key: string;
  project: string;
  terminalId: string | null;
}

interface BoardStore extends BoardPrefs {
  chat: BoardChat | null;
  /** A card's own preview choice, over its group's, until the groups change. */
  overrides: Record<string, boolean>;
  setScope: (scope: BoardScope) => void;
  setSort: (sort: BoardSort) => void;
  setSize: (size: BoardPreviewSize) => void;
  setKind: (kind: BoardPreviewKind) => void;
  /** Which groups hide their preview; every card's own choice goes with it. */
  setHidden: (hidden: BoardGroup[]) => void;
  setPreview: (key: string, shown: boolean) => void;
  openChat: (chat: BoardChat) => void;
  closeChat: () => void;
}

const KEY = "lpm-board";
const DEFAULTS: BoardPrefs = { scope: "project", sort: "status", hidden: [], size: "medium", kind: "chat" };

function readPrefs(): BoardPrefs {
  return readLocalJson(
    KEY,
    (value) => {
      const v = value as Partial<BoardPrefs> | null;
      if (!v || typeof v !== "object") return undefined;
      return {
        scope: v.scope === "all" ? "all" : "project",
        sort: v.sort === "manual" ? "manual" : "status",
        hidden: Array.isArray(v.hidden) ? BOARD_GROUPS.filter((g) => v.hidden?.includes(g)) : [],
        size: typeof v.size === "string" && v.size in PREVIEW_SIZES ? v.size : DEFAULTS.size,
        kind: v.kind === "terminal" ? "terminal" : "chat",
      };
    },
    DEFAULTS,
  );
}

export const useBoard = create<BoardStore>((set, get) => {
  const keep = (prefs: Partial<BoardPrefs>, also: Partial<BoardStore> = {}) => {
    set({ ...prefs, ...also });
    const { scope, sort, hidden, size, kind } = get();
    writeLocalJson(KEY, { scope, sort, hidden, size, kind });
  };
  return {
    ...readPrefs(),
    chat: null,
    overrides: {},
    setScope: (scope) => keep({ scope }),
    setSort: (sort) => keep({ sort }),
    setSize: (size) => keep({ size }),
    setKind: (kind) => keep({ kind }),
    setHidden: (hidden) => keep({ hidden }, { overrides: {} }),
    setPreview: (key, shown) => set((s) => ({ overrides: { ...s.overrides, [key]: shown } })),
    openChat: (chat) => set({ chat }),
    closeChat: () => set({ chat: null }),
  };
});
