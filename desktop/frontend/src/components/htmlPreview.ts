import { useEffect, useState } from "react";
import { HtmlPreviewRoot } from "../../bridge/commands";
import { basename } from "../path";
import { isPeerMarked } from "../peer/markers";

const HTML_RE = /\.html?$/i;

export function isHtmlPath(path: string): boolean {
  return HTML_RE.test(path);
}

// The page's URL: its folder's address, then its name, so what it links
// resolves beside it.
export function previewSrc(folder: string, name: string): string {
  return `${folder}/${encodeURIComponent(name)}`;
}

// Undefined while asking; null for a page this machine doesn't hold, which
// renders from its text.
export function useHtmlPreviewSrc(absPath: string | undefined): string | null | undefined {
  const [src, setSrc] = useState<{ path: string; src: string | null } | null>(null);
  const path = absPath && !isPeerMarked(absPath) ? absPath : null;
  useEffect(() => {
    if (!path) return;
    let live = true;
    HtmlPreviewRoot(path).then(
      (folder) => live && setSrc({ path, src: folder ? previewSrc(folder, basename(path)) : null }),
      () => live && setSrc({ path, src: null }),
    );
    return () => {
      live = false;
    };
  }, [path]);
  if (!path) return null;
  return src?.path === path ? src.src : undefined;
}
