import { createContext, useContext, useMemo, useState, type MouseEvent } from "react";
import type { ActionInfo } from "../types";

/** Opens an option's own menu from a button's menu. */
export interface OptionMenuHost {
  open: (e: MouseEvent, option: ActionInfo) => void;
  // The path of the option whose menu is open.
  shown: string | null;
}

/** Null where a button's options have no menu of their own. */
export const OptionMenuContext = createContext<OptionMenuHost | null>(null);

export const useOptionMenu = () => useContext(OptionMenuContext);

export interface OpenOptionMenu {
  x: number;
  y: number;
  path: string;
}

/** The option menu open on a project's page. */
export function useOptionMenuState() {
  const [menu, setMenu] = useState<OpenOptionMenu | null>(null);
  const shown = menu?.path ?? null;
  const host = useMemo<OptionMenuHost>(
    () => ({
      open: (e, option) => {
        e.preventDefault();
        setMenu({ x: e.clientX, y: e.clientY, path: option.name });
      },
      shown,
    }),
    [shown],
  );
  return { host, menu, close: () => setMenu(null) };
}
