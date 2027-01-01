import { useLayoutEffect, useRef, useState } from "react";
import type { Components } from "react-markdown";
import { GITHUB_HTML } from "../githubHtml";
import { markdownComponents, MessageMarkdown } from "../MessageMarkdown";
import { WRITTEN_PLUGINS } from "../markdownPlugins";
import { rehypeBreaks } from "../rehypeBreaks";
import { PullPicture } from "./PullPicture";

// About six lines. One more is shown rather than cut.
const SHOWN_PX = 128;
const LINE_PX = 24;

const HTML = [...GITHUB_HTML, rehypeBreaks];
const COMPONENTS: Components = {
  ...markdownComponents,
  img: ({ src, alt }) => <PullPicture src={typeof src === "string" ? src : undefined} alt={alt} />,
};

// A pull request's description, its start until asked for whole.
export function PullDescription({ text }: { text: string }) {
  const [whole, setWhole] = useState(false);
  const [long, setLong] = useState(false);
  const words = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = words.current;
    if (!el) return;
    const measure = () => el.offsetHeight > 0 && setLong(el.offsetHeight > SHOWN_PX + LINE_PX);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const cut = long && !whole;
  return (
    <>
      <div
        className={cut ? "overflow-hidden [mask-image:linear-gradient(to_bottom,black_calc(100%_-_28px),transparent)]" : undefined}
        style={cut ? { maxHeight: SHOWN_PX } : undefined}
      >
        <div ref={words} className="flow-root">
          <MessageMarkdown text={text} components={COMPONENTS} remarkPlugins={WRITTEN_PLUGINS} rehypePlugins={HTML} />
        </div>
      </div>
      {long && (
        <button
          type="button"
          onClick={() => setWhole((on) => !on)}
          aria-expanded={whole}
          aria-label={`${whole ? "Show less" : "Show more"} of the description`}
          className="mt-1 rounded text-[12px] font-medium text-[var(--accent-blue-text)] hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
        >
          {whole ? "Show less" : "Show more"}
        </button>
      )}
    </>
  );
}
