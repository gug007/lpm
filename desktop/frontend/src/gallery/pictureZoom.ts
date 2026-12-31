/** A picture zoomed in its fitted frame: how many times bigger, and how far its
 *  middle is from the frame's, in shares of the frame, so both hold when the
 *  window changes size. */
export interface PictureView {
  scale: number;
  x: number;
  y: number;
}

/** A place in the frame, from its middle, in shares of it. */
export interface FramePoint {
  x: number;
  y: number;
}

export const FITTED: PictureView = { scale: 1, x: 0, y: 0 };
export const MAX_ZOOM = 8;
const STEP = 1.25;
const MIDDLE: FramePoint = { x: 0, y: 0 };

const within = (value: number, most: number) => Math.min(Math.max(value, -most), most);

/** The picture always fills its frame. */
function settle({ scale, x, y }: PictureView): PictureView {
  const room = (scale - 1) / 2;
  return { scale, x: within(x, room) || 0, y: within(y, room) || 0 };
}

/** `times` bigger, what's under `at` staying under it. */
export function zoomBy(view: PictureView, times: number, at: FramePoint = MIDDLE): PictureView {
  const scale = Math.min(Math.max(view.scale * times, 1), MAX_ZOOM);
  if (scale - 1 < 0.005) return FITTED;
  const grown = scale / view.scale;
  return settle({ scale, x: at.x - (at.x - view.x) * grown, y: at.y - (at.y - view.y) * grown });
}

export const zoomIn = (view: PictureView) => zoomBy(view, STEP);
export const zoomOut = (view: PictureView) => zoomBy(view, 1 / STEP);
export const zoomWheel = (view: PictureView, deltaY: number, at: FramePoint) => zoomBy(view, Math.exp(-within(deltaY, 50) / 100), at);

export const moveBy = (view: PictureView, x: number, y: number): PictureView =>
  settle({ ...view, x: view.x + x, y: view.y + y });

const percent = (share: number) => `${+(share * 100).toFixed(3)}%`;

/** The picture as it's drawn: moved and grown, and cut at its frame, whose
 *  corners stay `radius` px round. */
export function pictureStyle({ scale, x, y }: PictureView, radius: number): { transform: string; clipPath: string } | undefined {
  if (scale === 1) return undefined;
  const cut = (offset: number, side: 1 | -1) => percent((1 - 1 / scale) / 2 + (side * offset) / scale);
  return {
    transform: `translate(${percent(x)}, ${percent(y)}) scale(${+scale.toFixed(4)})`,
    clipPath: `inset(${cut(y, -1)} ${cut(x, 1)} ${cut(y, 1)} ${cut(x, -1)} round ${+(radius / scale).toFixed(3)}px)`,
  };
}
