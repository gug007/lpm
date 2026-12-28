import { useCallback, useEffect, useState } from "react";
import { measureEach } from "../components/measureEach";
import { CHECKS_AT_ONCE, checkCopy, type CopyCheck, type CopyChecks } from "../copyCheck";
import type { ProjectInfo } from "../types";

const NONE: CopyChecks = new Map();

// What deleting each copy would lose, by its folder; absent while that's still
// being read. `recheck` forgets it all and looks again; `look` reads one copy
// again and keeps what's known about it until then.
export function useCopyChecks(
  copies: readonly ProjectInfo[],
  { on = true, expectMerged = false }: { on?: boolean; expectMerged?: boolean } = {},
): { checks: CopyChecks; recheck: () => void; look: (root: string) => void } {
  const [checks, setChecks] = useState<CopyChecks>(NONE);
  const [round, setRound] = useState(0);
  const roots = on ? copies.map((p) => p.root) : [];
  const key = [round, expectMerged, ...roots].join("\n");

  useEffect(() => {
    setChecks(NONE);
    let live = true;
    const put = (root: string, check: CopyCheck) => {
      if (live) setChecks((prev) => new Map(prev).set(root, check));
    };
    const stop = measureEach<CopyCheck>(
      roots,
      (root) => checkCopy(root, { expectMerged, onWork: (check) => put(root, check) }),
      (root, check) => check && put(root, check),
      CHECKS_AT_ONCE,
    );
    return () => {
      live = false;
      stop();
    };
    // `key` stands for `roots`: a new array with the same copies has nothing new to check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const recheck = useCallback(() => {
    setChecks(NONE);
    setRound((n) => n + 1);
  }, []);
  const look = useCallback(
    (root: string) =>
      void checkCopy(root, { expectMerged }).then((check) => setChecks((prev) => new Map(prev).set(root, check))),
    [expectMerged],
  );
  return { checks, recheck, look };
}
