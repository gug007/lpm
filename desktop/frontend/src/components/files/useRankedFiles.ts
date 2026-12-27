import { useMemo } from "react";
import { filePlace, type FilePlace } from "./filePlace";
import { rankFiles, type IndexEntry, type RankedFiles } from "./filesFilter";

interface FilteredFiles {
  // null while there is no filter, or nothing to rank yet.
  ranked: RankedFiles | null;
  // Where in the file to open it, when the filter ends in a line.
  place: FilePlace | null;
}

// The filter's matches among `source`. A trailing `:line` is a place in the file,
// unless a file really has it in its name.
export function useRankedFiles(source: IndexEntry[] | null, query: string): FilteredFiles {
  return useMemo(() => {
    const place = filePlace(query);
    const asTyped = source && rankFiles(source, query);
    if (!place || asTyped?.total) return { ranked: asTyped, place: null };
    return { ranked: source && rankFiles(source, place.name), place };
  }, [source, query]);
}
