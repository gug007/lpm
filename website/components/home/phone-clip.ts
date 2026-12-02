import { LESSONS_ANCHOR } from "@/lib/links";

export type PhoneClip = {
  src: string;
  poster: string;
  label: string;
  width: number;
  height: number;
  heading: string;
  blurb: string;
  // Where the lesson the clip stands in front of plays in full.
  lessonHref: string;
};

// The tour on /best-terminal-for-claude-code-and-codex, recorded from the live
// demo in a 784px-wide window so the app lays out narrow enough to read on a
// phone. Re-record it when the sidebar or composer changes look.
export const NEEDS_YOU_CLIP: PhoneClip = {
  src: "/screenrecording/agent-needs-you.mp4",
  poster: "/screenrecording/agent-needs-you-poster.webp",
  label:
    "lpm with Claude Code working in saas-app while Codex in ml-pipeline waits on a question. The Codex row is opened, answered, and finishes with a check.",
  width: 1104,
  height: 980,
  heading: "See which agent needs you, and answer it",
  blurb:
    "Codex stops to ask before it commits. Open it, answer, and it finishes while Claude Code keeps working.",
  lessonHref: LESSONS_ANCHOR,
};
