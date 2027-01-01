import { useEffect, useState } from "react";
import { PullRequestAbout } from "../../bridge/commands";
import type { PullAbout } from "../pulls";

const same = (a: PullAbout | null, b: PullAbout) =>
  a !== null && (Object.keys(b) as (keyof PullAbout)[]).every((key) => a[key] === b[key]);

/** Who opened a pull request and why, read beside its changes each time they are
 *  (`reads`). Null until then, and for good on a computer that can't say. */
export function usePullAbout(root: string, number: number, reads: number): PullAbout | null {
  const [about, setAbout] = useState<PullAbout | null>(null);
  useEffect(() => {
    if (reads === 0) return;
    let live = true;
    PullRequestAbout(root, number).then(
      (next) => live && setAbout((prev) => (same(prev, next) ? prev : next)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [root, number, reads]);
  return about;
}
