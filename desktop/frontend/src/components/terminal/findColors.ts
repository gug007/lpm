import type { ITheme } from "@xterm/xterm";
import { contrast } from "../../faintText";

const DARK = {
  matchBackground: "#5c4a00",
  matchBorder: "#7a6400",
  matchOverviewRuler: "#a88a00",
  activeMatchBackground: "#9e6a03",
  activeMatchBorder: "#c98a08",
  activeMatchColorOverviewRuler: "#ffb224",
};

const LIGHT = {
  matchBackground: "#fff1a8",
  matchBorder: "#e3c84a",
  matchOverviewRuler: "#e3c84a",
  activeMatchBackground: "#ffc53d",
  activeMatchBorder: "#c98a08",
  activeMatchColorOverviewRuler: "#c98a08",
};

export type FindColors = typeof DARK;

/** The colors Find paints behind its matches: the terminal's own text sits on
 *  them, so they are pale where that text is dark. */
export function findColors(theme: ITheme | undefined): FindColors {
  const background = theme?.background ?? "";
  return contrast(background, "#000000") > contrast(background, "#ffffff") ? LIGHT : DARK;
}
