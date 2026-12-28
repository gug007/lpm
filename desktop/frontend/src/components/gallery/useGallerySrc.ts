import { useCallback } from "react";
import { mediaSrc } from "../fileMedia";
import { useMediaHttpBase } from "../useMediaHttpBase";

// Where a gallery file loads from: the media scheme, which streams a paired
// computer's files from there. Null until Linux knows its loopback address.
export function useGallerySrc(): (path: string | null, version?: number) => string | null {
  const { base, ready } = useMediaHttpBase(true);
  return useCallback((path, version) => (path && ready ? mediaSrc(path, undefined, base, version) : null), [base, ready]);
}
