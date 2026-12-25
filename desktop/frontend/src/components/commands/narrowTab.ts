import { createContext, useContext, type RefObject } from "react";
import { useNarrowerThan } from "../../hooks/useNarrowerThan";

// Narrower than this, the 300px list leaves the editor beside it no room for its
// fields, so the Skills tab shows one of them at a time.
const ONE_SIDE_BELOW_PX = 640;

export const NarrowTabContext = createContext(false);

/** Whether the Skills tab shows one side at a time, its title row in icons. */
export const useNarrowTab = (): boolean => useContext(NarrowTabContext);

export const useIsNarrowTab = (ref: RefObject<HTMLElement | null>): boolean => useNarrowerThan(ref, ONE_SIDE_BELOW_PX);
