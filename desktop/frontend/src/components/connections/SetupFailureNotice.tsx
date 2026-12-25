import { useEffect, useRef } from "react";
import type { SetupFailure } from "../../peer/serverSetup";
import { modalErrorTextClass } from "../../forms/styles";
import { OutputTail } from "../ui/OutputTail";
import { CopyCommandButton } from "./CopyCommandButton";

// Why a server's setup stopped. What the installer printed stays in a box of
// its own, so a long log can't push the steps or the buttons out of view.
export function SetupFailureNotice({ failure, folder }: { failure: SetupFailure; folder?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [failure]);

  return (
    <div ref={ref} className="flex min-w-0 scroll-mb-16 flex-col gap-2">
      <div className="flex items-center gap-3">
        <p
          role="alert"
          className={`min-w-0 flex-1 select-text whitespace-pre-line leading-relaxed [overflow-wrap:anywhere] ${modalErrorTextClass}`}
        >
          {failure.words}
        </p>
        {failure.output && <CopyCommandButton command={failure.output} />}
      </div>
      {failure.output && <OutputTail text={failure.output} label="The installer's last lines" />}
      {folder && (
        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          You can still open one folder on it as a project. Nothing is installed there, and the server is already filled
          in.
        </p>
      )}
    </div>
  );
}
