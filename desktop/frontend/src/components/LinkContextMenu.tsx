import { useState } from "react";
import { createPortal } from "react-dom";
import { Copy, ExternalLink, Link2 } from "lucide-react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { copyToClipboard } from "../copyToClipboard";
import { useEventListener } from "../hooks/useEventListener";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuShell } from "./ui/ContextMenuShell";

const WEB_LINK = /^(https?:\/\/|mailto:)/i;

interface LinkMenuAt {
  link: HTMLElement;
  href: string;
  /** What's selected around the link, when that's more than the link itself. */
  selected: string;
  x: number;
  y: number;
}

function selectedAround(link: HTMLElement): string {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.containsNode(link, true)) return "";
  const text = selection.toString().trim();
  if (text !== link.textContent?.trim()) return text;
  // WebKit selects a link's words as it is right-clicked.
  selection.removeAllRanges();
  return "";
}

// Through the link's own click handler, which knows where it goes. A link that
// is gone by now would load its page in this window instead.
function open({ link, href }: LinkMenuAt) {
  if (link.isConnected) link.click();
  else if (WEB_LINK.test(href)) BrowserOpenURL(href);
}

// The right-click menu of every link in the window, ahead of any menu around it.
// The web engine's own "Open Link" skips the link's click handler and loads the
// page in place of the app.
export function LinkContextMenu() {
  const [at, setAt] = useState<LinkMenuAt | null>(null);
  const close = () => setAt(null);

  useEventListener(
    "contextmenu",
    (e) => {
      if (import.meta.env.DEV && e.shiftKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLElement>("a[href]") : null;
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      const href = link.getAttribute("href") ?? "";
      setAt({ link, href, selected: selectedAround(link), x: e.clientX, y: e.clientY });
    },
    document,
    true,
    true,
  );
  useEventListener(
    "scroll",
    (e) => {
      if (e.target instanceof Node && at && e.target.contains(at.link)) close();
    },
    window,
    at !== null,
    true,
  );

  if (!at) return null;
  const pick = (action: () => void) => () => {
    action();
    close();
  };
  const web = WEB_LINK.test(at.href);
  return createPortal(
    // A press in the menu isn't one outside the popover its link may be in.
    <div className="contents" onMouseDown={(e) => e.stopPropagation()}>
      <ContextMenuShell x={at.x} y={at.y} onClose={close}>
        <ContextMenuItem
          label={web ? "Open link" : "Open"}
          icon={<ExternalLink size={12} />}
          onClick={pick(() => open(at))}
        />
        {!at.href.startsWith("#") && (
          <ContextMenuItem
            label={web ? "Copy link" : "Copy path"}
            icon={<Link2 size={12} />}
            onClick={pick(() => void copyToClipboard(at.href))}
          />
        )}
        {at.selected && (
          <ContextMenuItem
            label="Copy selected text"
            icon={<Copy size={12} />}
            onClick={pick(() => void copyToClipboard(at.selected))}
          />
        )}
      </ContextMenuShell>
    </div>,
    // The conversation has the terminal theme's colors.
    at.link.closest(".conversation-surface") ?? document.body,
  );
}
