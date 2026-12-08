import { useLayoutEffect, useState, type RefObject } from "react";
import { usePageTheme } from "../../hooks/usePageTheme";
import { useTerminalTheme } from "../../hooks/useTerminalTheme";
import { readDiagramColors } from "./diagramColors";
import type { DiagramPicture } from "./diagramPicture";
import { drawDiagram, drawnDiagram } from "./drawDiagram";

// How long a diagram is on the page before it's drawn, so one scrolled past or
// still being written isn't.
const SETTLE_MS = 120;

// The diagram `code` draws, in the colours where `place` is: undefined until
// it's drawn, and null when it can't be. It's drawn only once it's `wanted`, and
// the one shown stays until the next is ready.
export function useDiagram(
  code: string,
  place: RefObject<Element | null>,
  wanted: boolean,
): DiagramPicture | null | undefined {
  const [picture, setPicture] = useState<DiagramPicture | null>();
  const { themeStyle } = useTerminalTheme();
  const pageTheme = usePageTheme();
  useLayoutEffect(() => {
    if (!wanted || !place.current) return;
    const colors = readDiagramColors(place.current);
    const known = drawnDiagram(code, colors);
    if (known !== undefined) {
      setPicture(known);
      return;
    }
    const gone = new AbortController();
    const timer = setTimeout(() => {
      void drawDiagram(code, colors, gone.signal).then((made) => {
        if (!gone.signal.aborted) setPicture(made);
      });
    }, SETTLE_MS);
    return () => {
      gone.abort();
      clearTimeout(timer);
    };
  }, [code, place, wanted, themeStyle, pageTheme]);
  return picture;
}
