import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** A review comment's words, its first lines until asked for whole. `clamp` is
 *  the line-clamp class that cuts it. */
export function PrCommentText({
  author,
  clamp,
  className,
  lead,
  body,
}: {
  author: string;
  clamp: string;
  className: string;
  /** Who said it, for a reply that starts with it. */
  lead?: ReactNode;
  body: string;
}) {
  const [whole, setWhole] = useState(false);
  const [cut, setCut] = useState(false);
  const text = useRef<HTMLParagraphElement>(null);

  // The same words can take more lines later, once a scrollbar narrows the list.
  useLayoutEffect(() => {
    const el = text.current;
    if (!el || whole) return;
    const measure = () => setCut(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [body, whole]);

  return (
    <>
      <p ref={text} className={`${whole ? "" : clamp} whitespace-pre-wrap break-words ${className}`}>
        {lead}
        {body}
      </p>
      {cut && (
        <button
          type="button"
          onClick={() => setWhole((on) => !on)}
          aria-expanded={whole}
          aria-label={`${whole ? "Show less" : "Show more"} of ${author}'s comment`}
          className="mt-0.5 rounded text-[11.5px] font-medium text-[var(--accent-blue-text)] hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
        >
          {whole ? "Show less" : "Show more"}
        </button>
      )}
    </>
  );
}
