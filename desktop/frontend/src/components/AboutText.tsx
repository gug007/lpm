import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { markdownComponents } from "./MessageMarkdown";

// An About as written, in Markdown, its links clickable.
export function AboutText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`select-text break-words [&>:first-child]:mt-0 [&>:last-child]:mb-0 ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
