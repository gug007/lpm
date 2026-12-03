import { useMediaPreview } from "../../mediaPreview";

const STATUS = "text-[13px] text-white/60";

// The open video, playing from where the reply left it.
export function MediaViewerVideo({ path, startAt }: { path: string; startAt?: number }) {
  const video = useMediaPreview(path, "video");
  if (video.error) return <p className={STATUS}>{video.error}</p>;
  if (!video.src) return <p className={STATUS}>Loading…</p>;
  return (
    <video
      src={video.src}
      controls
      autoPlay
      playsInline
      preload="metadata"
      onError={video.onError}
      onLoadedMetadata={(e) => {
        video.onLoadedMetadata(e);
        if (startAt) e.currentTarget.currentTime = startAt;
      }}
      className="max-h-full max-w-full rounded-[10px] bg-black"
    />
  );
}
