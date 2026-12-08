import type { DiagramColors } from "./diagramColors";
import { drawDiagram } from "./drawDiagram";

// The page lpm Link draws its diagrams on, as the desktop draws them
// (`npm run build:phone-diagram` puts it in mobile/shared/web/diagram).

interface PhoneDiagram {
  /** A PNG, in base64. */
  png: string;
  width: number;
  height: number;
}

// A phone won't hold a bitmap much longer than this.
const LONGEST = 4096;

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((done, failed) => {
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = failed;
    image.src = src;
  });
}

// `code` drawn at `scale` pixels to the point: null when it's no diagram.
async function drawForPhone(code: string, colors: DiagramColors, scale: number): Promise<PhoneDiagram | null> {
  const picture = await drawDiagram(code, colors);
  if (!picture) return null;
  const { width, height } = picture;
  const fit = Math.min(scale, LONGEST / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * fit);
  canvas.height = Math.ceil(height * fit);
  canvas.getContext("2d")!.drawImage(await load(picture.src), 0, 0, canvas.width, canvas.height);
  try {
    return { png: canvas.toDataURL("image/png").split(",")[1], width, height };
  } catch {
    // A picture with HTML in it can be shown but not read back.
    return null;
  } finally {
    // Its pixels go now rather than whenever it's collected.
    canvas.width = canvas.height = 0;
  }
}

Object.assign(window, { drawDiagram: drawForPhone });
