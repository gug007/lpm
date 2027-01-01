import { useCallback, useContext, useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import ReactMarkdown, { type Components, type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import { BrowserOpenURL } from "../../../bridge/runtime";
import type { ContentZoom } from "../../hooks/useContentZoom";
import { joinAbs } from "../../path";
import { markdownComponents } from "../MessageMarkdown";
import { GITHUB_HTML } from "../githubHtml";
import { PageReaderContext } from "../pageReader";
import { ReadFromHeading } from "../ReadFromHeading";
import { remarkCallouts } from "../remarkCallouts";
import { FilesMarkdownImage } from "./FilesMarkdownImage";
import { showFrontMatter } from "./frontMatter";
import { followRememberedAnchor, rememberAnchor, scrollToAnchor } from "./markdownAnchor";
import { markdownTarget } from "./markdownLinks";
import type { PageSearch } from "./pageFinder";
import { PageSearchBar } from "./PageSearchBar";
import { usePageFind } from "./usePageFind";

export interface MarkdownPreviewOptions {
  zoom: ContentZoom;
  projectRoot: string;
  onOpenFile: (path: string) => void;
  // The SSH project's folder, for a file on its host, where its images are too.
  hostRoot?: string;
  // Takes ⌘F, as the page in front.
  listening: boolean;
  // What was being looked for, when the page goes with its find bar open.
  onLeaveFind?: (path: string, search: PageSearch) => void;
}

interface FilesMarkdownPreviewProps extends MarkdownPreviewOptions {
  text: string;
  path: string;
}

const REMARK_PLUGINS: Options["remarkPlugins"] = [remarkGfm, remarkCallouts];
const IMAGE_CLASS = "my-2 inline-block max-w-full rounded-md";
const HEADING_RULE =
  "group/heading relative mb-3 border-b border-[var(--border)] pb-1.5 font-semibold first:mt-0";

// A Markdown file rendered instead of edited, GitHub-style. Links to other
// project files open them here; images beside the file are read from disk.
export function FilesMarkdownPreview({
  text,
  path,
  zoom,
  projectRoot,
  onOpenFile,
  hostRoot,
  listening,
  onLeaveFind,
}: FilesMarkdownPreviewProps) {
  const components = useMemo<Components>(
    () => ({
      ...markdownComponents,
      a({ children, href, title }) {
        const target = href ? markdownTarget(path, href) : null;
        return (
          <a
            href={href}
            title={title}
            onClick={(e) => {
              e.preventDefault();
              if (target?.kind === "external") BrowserOpenURL(target.url);
              else if (target?.kind === "file") {
                rememberAnchor(joinAbs(projectRoot, target.path), href ?? "");
                onOpenFile(target.path);
              }
              else if (href) {
                const page = e.currentTarget.closest<HTMLElement>("[data-files-preview]");
                if (page) scrollToAnchor(page, href);
              }
            }}
            className="text-[var(--accent-blue,#3b82f6)] underline hover:opacity-80"
          >
            {children}
          </a>
        );
      },
      img({ src, alt, width, height }) {
        const target = src ? markdownTarget(path, src) : null;
        if (target?.kind === "file") {
          return (
            <FilesMarkdownImage
              absPath={joinAbs(projectRoot, target.path)}
              hostRoot={hostRoot}
              alt={alt ?? ""}
              width={width}
              height={height}
            />
          );
        }
        return <img src={src} alt={alt} width={width} height={height} className={IMAGE_CLASS} />;
      },
      // Chat paragraphs keep their line breaks; a document joins them. The
      // legacy align attribute is how READMEs centre a block.
      p({ children, align }: { children?: ReactNode; align?: string }) {
        return (
          <p
            className="my-2 break-words leading-relaxed"
            style={align ? { textAlign: align as CSSProperties["textAlign"] } : undefined}
          >
            {children}
          </p>
        );
      },
      h1({ children }) {
        return (
          <h1 className={`${HEADING_RULE} mt-6 text-xl`}>
            <ReadFromHeading />
            {children}
          </h1>
        );
      },
      h2({ children }) {
        return (
          <h2 className={`${HEADING_RULE} mt-5 text-lg`}>
            <ReadFromHeading />
            {children}
          </h2>
        );
      },
      h3({ children }) {
        return (
          <h3 className="group/heading relative mb-2 mt-4 text-base font-semibold first:mt-0">
            <ReadFromHeading />
            {children}
          </h3>
        );
      },
    }),
    [path, projectRoot, onOpenFile, hostRoot],
  );

  const reader = useContext(PageReaderContext);
  const { surfaceRef } = zoom;
  const readRef = reader?.pageRef;
  const pageRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useCallback(
    (el: HTMLDivElement | null) => {
      pageRef.current = el;
      surfaceRef(el);
      readRef?.(el);
    },
    [surfaceRef, readRef],
  );

  const contentRef = useRef<HTMLDivElement>(null);
  const document = useMemo(() => showFrontMatter(text), [text]);
  useEffect(() => {
    const page = contentRef.current?.parentElement;
    if (page) followRememberedAnchor(page, joinAbs(projectRoot, path));
  }, [document, projectRoot, path]);

  const find = usePageFind(pageRef, listening, (search) => onLeaveFind?.(path, search));

  // Parsed again only when the file changes, not when a reading starts, the zoom
  // does or a find goes from match to match.
  const rendered = useMemo(
    () => (
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={GITHUB_HTML} components={components}>
        {document}
      </ReactMarkdown>
    ),
    [document, components],
  );

  return (
    <div className="relative h-full">
      {find.request && <PageSearchBar finder={find.finder} request={find.request} onClose={find.close} />}
      <div
        ref={scrollerRef}
        data-files-preview
        tabIndex={-1}
        // Room for the player over the bottom of the page while it's read.
        className={`h-full overflow-y-auto outline-none ${reader?.reading ? "scroll-pb-24" : ""}`}
      >
        <div
          ref={contentRef}
          className={`mx-auto max-w-3xl select-text px-8 pt-6 text-sm text-[var(--text-primary)] ${reader?.reading ? "pb-28" : "pb-6"}`}
          style={{ zoom: zoom.zoom }}
        >
          {rendered}
        </div>
      </div>
    </div>
  );
}
