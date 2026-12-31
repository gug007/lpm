import type { CSSProperties } from "react";
import { FITTED, MAX_ZOOM, zoomIn, zoomOut } from "../../gallery/pictureZoom";
import { ZoomControl } from "../ui/ZoomControl";
import type { PictureZoom } from "./usePictureZoom";

// Light on dark on any theme, as the viewer is.
const DARK = {
  "--bg-secondary": "rgba(255,255,255,0.14)",
  "--bg-hover": "rgba(255,255,255,0.16)",
  "--text-muted": "rgba(255,255,255,0.8)",
  "--text-primary": "#fff",
} as CSSProperties;

// The open picture's zoom: 100% is fitted, which the middle button goes back to.
export function GalleryZoom({ zoom: { view, change } }: { zoom: PictureZoom }) {
  return (
    <div style={DARK}>
      <ZoomControl
        percent={Math.round(view.scale * 100)}
        onZoomIn={() => change(zoomIn)}
        onZoomOut={() => change(zoomOut)}
        onReset={() => change(() => FITTED)}
        canZoomIn={view.scale < MAX_ZOOM}
        canZoomOut={view.scale > 1}
      />
    </div>
  );
}
