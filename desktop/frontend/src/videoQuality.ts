// How good a video's picture is, and so how long it takes to make:
// explaincast's three levels, as every place that offers them words them.

export type VideoQuality = "low" | "normal" | "high";

interface QualityInfo {
  name: string;
  /** Under the choice in Video settings. */
  about: string;
  /** Beside the choice on a card. */
  hint: string;
  /** How long until a video of an answer is in. */
  wait: string;
  recording: string;
  picture: string;
  /** Whether names and spelling on screen are checked against the narration. */
  names: string;
}

export const VIDEO_QUALITY_INFO: Record<VideoQuality, QualityInfo> = {
  low: {
    name: "Low",
    about: "Fastest to make, for a first look",
    hint: "Fastest to make",
    wait: "Fastest to make. Keep working.",
    recording: "Skips the pauses",
    picture: "More compressed",
    names: "Not checked",
  },
  normal: {
    name: "Normal",
    about: "Good for most videos",
    hint: "Good for most videos",
    wait: "Ready in 5 to 15 minutes. Keep working.",
    recording: "In real time",
    picture: "Clear",
    names: "Checked when done",
  },
  high: {
    name: "High",
    about: "Takes the longest to make",
    hint: "Takes the longest",
    wait: "Takes longer than Normal. Keep working.",
    recording: "In real time",
    picture: "Sharp text in zooms",
    names: "Checked when done",
  },
};

export const VIDEO_QUALITIES: readonly VideoQuality[] = ["low", "normal", "high"];

export const DEFAULT_VIDEO_QUALITY: VideoQuality = "normal";

export const isVideoQuality = (value: unknown): value is VideoQuality => VIDEO_QUALITIES.some((q) => q === value);

export const betterThan = (quality: VideoQuality): VideoQuality[] =>
  VIDEO_QUALITIES.slice(VIDEO_QUALITIES.indexOf(quality) + 1);

/** "Low quality"; the normal one goes unsaid. */
export const qualityLabel = (quality?: VideoQuality): string | null =>
  quality && quality !== DEFAULT_VIDEO_QUALITY ? `${VIDEO_QUALITY_INFO[quality].name} quality` : null;

/** What the setting holds for `quality`: nothing for the one it starts with. */
export const savedVideoQuality = (quality: VideoQuality) => (quality === DEFAULT_VIDEO_QUALITY ? undefined : quality);
