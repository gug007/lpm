import { useState } from "react";
import { useBrowserUrls } from "../../store/browserUrls";
import { GlobeIcon } from "../icons";

function faviconFor(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return `${u.origin}/favicon.ico`;
  } catch {
    return null;
  }
}

// The in-pane browser has no IPC to report its real favicon, so guess it from
// the origin and fall back to a globe when that 404s or doesn't decode (some
// servers answer /favicon.ico with an HTML page → naturalWidth 0).
export function BrowserTabIcon({ id }: { id: string }) {
  const url = useBrowserUrls((s) => s.urls[id]);
  const src = faviconFor(url);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  if (!src || src === brokenSrc) return <GlobeIcon />;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => setBrokenSrc(src)}
      onLoad={(e) => { if (e.currentTarget.naturalWidth === 0) setBrokenSrc(src); }}
      className="h-3.5 w-3.5 rounded-sm"
    />
  );
}
