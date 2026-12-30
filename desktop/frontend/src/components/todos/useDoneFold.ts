import { useEffect, useState } from "react";

// Whether "Done this week" is open: as it was left, or open by itself while a
// search is on, so a finished to-do it finds shows.
export function useDoneFold(searching: boolean): [boolean, () => void] {
  const [open, setOpen] = useState(false);
  const [foldedInSearch, setFoldedInSearch] = useState(false);
  useEffect(() => {
    if (!searching) setFoldedInSearch(false);
  }, [searching]);
  return searching
    ? [!foldedInSearch, () => setFoldedInSearch((on) => !on)]
    : [open, () => setOpen((on) => !on)];
}
