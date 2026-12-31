import { useEffect, useState } from "react";
import { parseCaptions, type Caption } from "../captions";

const NONE: Caption[] = [];

/** The captions file at `src`, read once it's asked for; none while it isn't there. */
export function useCaptions(src: string | null): Caption[] {
  const [read, setRead] = useState<{ src: string; captions: Caption[] } | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    void fetch(src)
      .then((r) => (r.ok ? r.text() : ""))
      .then((vtt) => {
        if (live) setRead({ src, captions: parseCaptions(vtt) });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [src]);
  return read && read.src === src ? read.captions : NONE;
}
