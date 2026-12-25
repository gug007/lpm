import { createContext, useContext, type RefObject } from "react";
import { useNarrowerThan } from "./useNarrowerThan";

// Narrower than this, checks, push, branch and commit don't fit on one line
// with their words, as in a column of three projects side by side.
const COMPACT_BELOW_PX = 520;

export const FooterCompactContext = createContext(false);

/** Whether a footer button leaves its word to its tooltip. */
export const useFooterCompact = (): boolean => useContext(FooterCompactContext);

export const useIsCompactFooter = (ref: RefObject<HTMLElement | null>): boolean => useNarrowerThan(ref, COMPACT_BELOW_PX);
