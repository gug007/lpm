import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../../localJson";

// How a changed picture is compared, for every review and the next start.

export const IMAGE_DIFF_WAYS = [
  { value: "sides", label: "Side by side" },
  { value: "swipe", label: "Swipe" },
  { value: "fade", label: "Fade" },
] as const;

export type ImageDiffWay = (typeof IMAGE_DIFF_WAYS)[number]["value"];

interface Prefs {
  way: ImageDiffWay;
  /** A changed SVG shows as the picture it draws, rather than as its text. */
  svgPicture: boolean;
}

interface ImageDiffStore extends Prefs {
  setWay: (way: ImageDiffWay) => void;
  setSvgPicture: (svgPicture: boolean) => void;
}

const KEY = "lpm-image-diff";
const DEFAULTS: Prefs = { way: "sides", svgPicture: false };

function readPrefs(): Prefs {
  return readLocalJson(
    KEY,
    (value) => {
      const saved = value as Partial<Prefs> | null;
      const way = IMAGE_DIFF_WAYS.find((w) => w.value === saved?.way)?.value ?? DEFAULTS.way;
      return { way, svgPicture: saved?.svgPicture === true };
    },
    DEFAULTS,
  );
}

export const useImageDiffWay = create<ImageDiffStore>((set, get) => {
  const change = (next: Partial<Prefs>) => {
    set(next);
    const { way, svgPicture } = get();
    writeLocalJson(KEY, { way, svgPicture });
  };
  return {
    ...readPrefs(),
    setWay: (way) => change({ way }),
    setSvgPicture: (svgPicture) => change({ svgPicture }),
  };
});
