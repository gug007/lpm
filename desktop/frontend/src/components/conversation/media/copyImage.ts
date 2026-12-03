import { copyPng } from "../../../copyPng";

// Puts the picture at `src` on the clipboard as a PNG, whatever it was saved
// as; the media scheme allows reading it back.
export function copyImage(src: string): Promise<void> {
  return copyPng(toPng(src));
}

async function toPng(src: string): Promise<Blob> {
  const blob = await (await fetch(src)).blob();
  if (blob.type === "image/png") return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((png) => (png ? resolve(png) : reject(new Error("Couldn't copy the image"))), "image/png"),
  );
}
