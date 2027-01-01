import { Image } from "lucide-react";
import { openLink } from "../messageLinks";

// A picture in a description as a link to it: GitHub shows many only to who is signed in there.
export function PullPicture({ src, alt }: { src?: string; alt?: string }) {
  if (!src) return null;
  return (
    <a
      href={src}
      onClick={(e) => openLink(e, src)}
      className="inline-flex items-center gap-1 text-[var(--accent-blue-text)] underline-offset-[3px] hover:underline"
    >
      <Image size={12} aria-hidden="true" />
      {alt || "Picture"}
    </a>
  );
}
