import { createContext } from "react";

/** Whether the Notes tab is the one on screen. Read by what must not outlast a
 *  look at it, so the rows themselves don't redraw as the tab is left. */
export const NotesShownContext = createContext(true);
