import { useState } from "react";
import { basename } from "../path";
import { isWindows } from "../platform";
import { useHtmlPreviewSrc } from "./htmlPreview";

interface FileViewerHtmlProps {
  text: string;
  absPath: string;
  // The page is on an SSH host, where nothing beside it can be loaded from.
  onHost?: boolean;
}

const FRAME = "block h-full w-full border-0 bg-white";

// A page with an origin of its own keeps its storage and loads its modules. On
// Windows lpm's commands answer by origin, so a page there gets none.
const SANDBOX = isWindows ? "allow-scripts allow-forms" : "allow-scripts allow-same-origin allow-forms";

// A page on this machine loads from the address lpm serves its folder at, so
// the stylesheets, scripts and images beside it load too; one on a paired
// computer or an SSH host renders from its text alone. Either way it runs
// outside the app's origin, where it can't call lpm: an inline page would share
// it if its sandbox allowed same-origin. A change to the file reloads the page.
export function FileViewerHtml({ text, absPath, onHost = false }: FileViewerHtmlProps) {
  const src = useHtmlPreviewSrc(onHost ? undefined : absPath);
  const [rev, setRev] = useState({ text, n: 0 });
  if (rev.text !== text) setRev({ text, n: rev.n + 1 });

  if (src === undefined) return null;
  const title = basename(absPath);
  return src ? (
    <iframe
      key={rev.n}
      src={src}
      title={title}
      sandbox={SANDBOX}
      className={FRAME}
    />
  ) : (
    <iframe srcDoc={text} title={title} sandbox="allow-scripts allow-forms" className={FRAME} />
  );
}
