import { useEffect, useState, type RefObject } from "react";
import { PageStill } from "../../bridge/commands";
import { isWindows } from "../platform";
import { useOverlayStore } from "../store/overlay";
import { usePageHoles, watchPage } from "./pageHoles";

// How long a picture outlives its dialog, for the page to be back over it.
const STILL_LINGERS_MS = 300;

interface LivePage {
  // Whether the page belongs on screen now.
  shown: boolean;
  // The page's picture, to draw in its place while it's off screen.
  still: string | null;
  // Painted under a page a dialog is darkening, which lets a little of what's
  // beneath it through.
  backing: string | undefined;
}

/** A page laid over `ref`: it stays up under the app's popups, with a hole for
 *  each, or steps aside for them where it can't be cut. Windows can't darken a
 *  live page, so there a picture of it takes its place under a dialog. */
export function useLivePage(id: string | null, ref: RefObject<HTMLElement | null>, active: boolean): LivePage {
  const cuts = usePageHoles((s) => s.cuts);
  const dimmed = usePageHoles((s) => s.dimmed);
  const covered = useOverlayStore((s) => s.count > 0);
  const still = useStill(id, active && cuts && dimmed && isWindows);
  const on = active && id !== null;

  useEffect(() => {
    if (on && cuts && ref.current) return watchPage(ref.current);
  }, [on, cuts, ref]);

  return {
    shown: active && (cuts ? !(still && dimmed) : !covered),
    still,
    backing: on && cuts && dimmed && !still ? "#000" : undefined,
  };
}

function useStill(id: string | null, wanted: boolean): string | null {
  const [still, setStill] = useState<string | null>(null);
  useEffect(() => {
    if (!id || !wanted) {
      const timer = setTimeout(() => setStill(null), STILL_LINGERS_MS);
      return () => clearTimeout(timer);
    }
    let live = true;
    PageStill(id).then(
      (jpeg) => live && setStill(jpeg && `data:image/jpeg;base64,${jpeg}`),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [id, wanted]);
  return still;
}
