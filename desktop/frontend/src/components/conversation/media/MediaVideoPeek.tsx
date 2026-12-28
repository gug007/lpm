import { useCallback, useEffect, useRef, useState } from "react";
import { useMediaPreview } from "../../mediaPreview";

// The video's own picture at second `at`, over its still. A seek waits for the
// one before it, so a pointer moving fast skips what it has already passed.
export function MediaVideoPeek({ path, version, at }: { path: string; version?: number; at: number }) {
  const preview = useMediaPreview(path, "video", false, version);
  const video = useRef<HTMLVideoElement>(null);
  const wanted = useRef(at);
  const [shown, setShown] = useState(false);
  const seek = useCallback(() => {
    const el = video.current;
    if (!el || el.readyState < HTMLMediaElement.HAVE_METADATA || el.seeking) return;
    if (Math.abs(el.currentTime - wanted.current) > 0.05) el.currentTime = wanted.current;
    else if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) setShown(true);
  }, []);
  useEffect(() => {
    wanted.current = at;
    seek();
  }, [at, seek]);
  if (!preview.src) return null;
  return (
    <video
      ref={video}
      src={preview.src}
      muted
      playsInline
      preload="metadata"
      aria-hidden
      tabIndex={-1}
      onLoadedMetadata={seek}
      onLoadedData={seek}
      onSeeked={() => {
        setShown(true);
        seek();
      }}
      onError={preview.onError}
      className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${shown ? "bg-black" : "opacity-0"}`}
    />
  );
}
