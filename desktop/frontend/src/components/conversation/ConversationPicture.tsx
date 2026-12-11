import { useState, type ComponentProps, type ComponentType } from "react";
import { markdownComponents } from "../MessageMarkdown";

const MarkdownLink = markdownComponents.a as ComponentType<ComponentProps<"a">>;

// A picture on the web in an answer, or a link to it when it doesn't load.
export function ConversationPicture({ src, alt }: { src?: string; alt?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src) return <>{alt}</>;
  if (failed) return <MarkdownLink href={src}>{alt || src}</MarkdownLink>;
  return <img src={src} alt={alt} onError={() => setFailed(true)} className="max-w-full rounded-lg" />;
}
