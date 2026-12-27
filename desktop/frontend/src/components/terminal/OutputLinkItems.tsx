import { copyToClipboard } from "../../copyToClipboard";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { openPrinted, printedFile } from "./pathLinkProvider";
import type { OutputLink, PageOpeners } from "./terminalLinks";

export interface OutputLinkItemsProps {
  link: OutputLink;
  cwd: string;
  sshRoot: string;
  pages: PageOpeners;
  onClose: () => void;
}

// The console menu's first rows, when it opens on a link.
export function OutputLinkItems({ link, cwd, sshRoot, pages, onClose }: OutputLinkItemsProps) {
  const pick = (action: () => void) => () => {
    action();
    onClose();
  };
  if (link.kind === "path") {
    const { path } = link;
    const copy = async () => copyToClipboard(await printedFile(path, cwd, sshRoot).catch(() => path.raw));
    return (
      <>
        <ContextMenuItem label="Open" onClick={pick(() => void openPrinted(path, cwd, sshRoot))} />
        <ContextMenuItem label="Copy path" onClick={pick(() => void copy())} />
      </>
    );
  }
  const { url } = link;
  return (
    <>
      {pages.inLpm && <ContextMenuItem label="Open in lpm" onClick={pick(() => pages.inLpm?.(url))} />}
      <ContextMenuItem label="Open in your default browser" onClick={pick(() => pages.outside(url))} />
      <ContextMenuItem label="Copy link" onClick={pick(() => void copyToClipboard(url))} />
    </>
  );
}
