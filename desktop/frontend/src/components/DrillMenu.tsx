import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useEventListener } from "../hooks/useEventListener";
import { ChevronLeftIcon, XIcon } from "./icons";
import { DrillCrumb } from "./DrillCrumb";
import { coveredByLayer } from "./ui/layers";

export interface DrillApi {
  push: (screen: DrillScreen) => void;
  pop: () => void;
  close: () => void;
}

export interface DrillScreen {
  title?: string;
  path?: string;
  // Overrides the DrillMenu panel width while this screen is shown.
  width?: string;
  // Stays in place while what `render` returns scrolls under it.
  heading?: ReactNode;
  render: (api: DrillApi) => ReactNode;
  // When true on a drilled screen, DrillMenu auto-pops up a level (e.g. the
  // menu's last item was dragged out and the submenu no longer exists).
  isEmpty?: () => boolean;
}

export function DrillMenu({
  root,
  initialStack,
  onClose,
  widthClassName = "w-72",
  showClose = true,
}: {
  root: DrillScreen;
  // Screens already drilled into when the menu opens, so a caller can open it
  // part-way down while Back still leads to the root.
  initialStack?: DrillScreen[];
  onClose: () => void;
  widthClassName?: string;
  showClose?: boolean;
}) {
  const [stack, setStack] = useState<DrillScreen[]>(initialStack ?? []);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const api: DrillApi = {
    push: (screen) => setStack((s) => [...s, screen]),
    pop: () => setStack((s) => s.slice(0, -1)),
    close: onClose,
  };
  const screen = stack.length ? stack[stack.length - 1] : root;
  const drilled = stack.length > 0;

  // Escape backs out one level, closing only from the root. Popping a drilled
  // screen stops immediately so an enclosing surface with its own document
  // Escape listener (e.g. Modal) doesn't also close; at the root the event
  // travels on so whichever surface is on top decides.
  useEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape") return;
      // Mid-drag, Escape cancels the drag, through dnd-kit's own listener.
      if (document.body.hasAttribute("data-lpm-drag")) return;
      if (coveredByLayer(panelRef.current)) return;
      if (drilled) {
        e.stopImmediatePropagation();
        api.pop();
      } else {
        onClose();
      }
    },
    document,
  );

  useEffect(() => {
    if (stack.length > 0 && screen.isEmpty?.()) setStack((s) => s.slice(0, -1));
  }, [root, stack, screen]);

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [stack.length]);

  const levels = [root, ...stack];
  const lastIndex = levels.length - 1;
  const crumbs = levels.flatMap((level, index) =>
    level.title
      ? [
          {
            title: level.title,
            path: level.path,
            index,
            current: index === lastIndex,
          },
        ]
      : [],
  );

  return (
    <div
      ref={panelRef}
      className={`relative flex max-h-[calc(100vh-2rem)] flex-col ${screen.width ?? widthClassName} overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] py-1.5 shadow-2xl`}
    >
      {showClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <XIcon />
        </button>
      )}
      {drilled &&
        (crumbs.length <= 1 ? (
          <button
            onClick={api.pop}
            className="mx-2 mb-1 flex shrink-0 items-center gap-1 self-start rounded-lg py-1 pl-1 pr-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center text-[var(--text-secondary)]">
              <ChevronLeftIcon />
            </span>
            <span className="min-w-0 truncate text-[12.5px] font-medium text-[var(--text-primary)]">
              {screen.title}
            </span>
          </button>
        ) : (
          <div className="mb-1 flex shrink-0 items-center gap-1 border-b border-[var(--border)] px-2 pb-1.5">
            <button
              onClick={api.pop}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <ChevronLeftIcon />
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden">
              {crumbs.map((crumb, i) => (
                <Fragment key={crumb.index}>
                  {i > 0 && (
                    <span className="shrink-0 select-none px-0.5 text-[12.5px] text-[var(--text-muted)]">
                      /
                    </span>
                  )}
                  {crumb.current ? (
                    <span className="min-w-0 truncate px-1.5 text-[12.5px] font-medium text-[var(--text-primary)]">
                      {crumb.title}
                    </span>
                  ) : crumb.path ? (
                    <DrillCrumb
                      title={crumb.title}
                      path={crumb.path}
                      onNavigate={() =>
                        setStack((s) => s.slice(0, crumb.index))
                      }
                    />
                  ) : (
                    <button
                      onClick={() => setStack((s) => s.slice(0, crumb.index))}
                      className="min-w-0 max-w-[140px] shrink truncate rounded-md px-1.5 py-0.5 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      {crumb.title}
                    </button>
                  )}
                </Fragment>
              ))}
            </div>
          </div>
        ))}
      {screen.heading}
      <div ref={scrollRef} className="min-h-0 overflow-y-auto overflow-x-hidden">
        {screen.render(api)}
      </div>
    </div>
  );
}
