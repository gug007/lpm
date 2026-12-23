import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useGitChanged } from "../../hooks/useGitChanged";
import { readImageVersion, unreadVersion, type ImageReview, type ImageSide, type SideState } from "./changedImage";

// A row a fast scroll only passes by reads nothing.
const SETTLE_MS = 80;

const SIDES: ImageSide[] = ["old", "new"];

type Versions = Record<ImageSide, SideState>;

const unread = (status: string | undefined): Versions => ({
  old: unreadVersion("old", status),
  new: unreadVersion("new", status),
});

/** Both versions of the changed picture shown in `ref`, read again when git says
 *  the file changed. What's on screen stays until the new version is here; a
 *  change made while it's out of sight waits until it's back. */
export function useChangedImage(
  ref: RefObject<HTMLElement | null>,
  { root, mode, base, head }: ImageReview,
  path: string,
  status: string | undefined,
  oldPath: string | undefined,
) {
  const [versions, setVersions] = useState<Versions>(() => unread(status));
  const [onScreen, setOnScreen] = useState(true);
  const asked = useRef({ old: 0, new: 0 });

  const review = useMemo(() => ({ root, mode, base, head }), [root, mode, base, head]);
  const read = useCallback(
    (sides: ImageSide[]) => {
      for (const side of sides) {
        const ask = ++asked.current[side];
        void readImageVersion(review, { path, status, oldPath }, side).then((version) => {
          if (asked.current[side] === ask) setVersions((was) => ({ ...was, [side]: version }));
        });
      }
    },
    [review, path, status, oldPath],
  );

  useEffect(() => {
    setVersions(unread(status));
    const latest = asked.current;
    const timer = window.setTimeout(() => read(SIDES), SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
      latest.old++;
      latest.new++;
    };
  }, [read, status]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => setOnScreen(entries[entries.length - 1].isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);

  const onChanged = useCallback(
    (files: string[] | null) => {
      if (head) return;
      if (files && !files.some((f) => f.toLowerCase() === path.toLowerCase())) return;
      // Files moving on disk leave the version in git as it was.
      read(files ? ["new"] : SIDES);
    },
    [head, path, read],
  );
  useGitChanged(root, onChanged, onScreen);

  return versions;
}
