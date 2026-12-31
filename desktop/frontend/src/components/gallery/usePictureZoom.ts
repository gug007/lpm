import { useCallback, useState } from "react";
import { FITTED, type PictureView } from "../../gallery/pictureZoom";

export interface PictureZoom {
  view: PictureView;
  change: (next: (view: PictureView) => PictureView) => void;
}

/** How the picture at `path` is zoomed; another file starts fitted. */
export function usePictureZoom(path: string): PictureZoom {
  const [held, setHeld] = useState({ path, view: FITTED });
  const change = useCallback(
    (next: (view: PictureView) => PictureView) =>
      setHeld((was) => {
        const from = was.path === path ? was.view : FITTED;
        const view = next(from);
        return view === was.view && was.path === path ? was : { path, view };
      }),
    [path],
  );
  return { view: held.path === path ? held.view : FITTED, change };
}
