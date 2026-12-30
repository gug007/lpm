import { useEffect, useRef } from "react";
import { HideQuickTerminal } from "../../../bridge/commands";
import { useTerminalFontSize } from "../../hooks/useTerminalFontSize";
import { useComposerStore } from "../../store/composer";
import { useReportTerminalInUse } from "../../hooks/useReportTerminalInUse";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import { useResolvedTheme, useSystemThemeSync } from "../../theme";
import { AppToaster } from "../AppToaster";
import { ComposerReopenBar } from "../ComposerReopenBar";
import { InteractivePane, type InteractivePaneHandle } from "../InteractivePane";
import { TerminalComposer } from "../TerminalComposer";
import { HISTORY_KEY } from "./keepAsTab";
import { QuickTerminalHeader } from "./QuickTerminalHeader";
import { useQuickTerminalEscape } from "./useQuickTerminalEscape";
import { useQuickTerminalSession } from "./useQuickTerminalSession";

const LABEL = "Quick terminal";
const noop = () => {};

// The window the quick terminal key drops over any app: one shell, with lpm's
// input under it.
export function QuickTerminalApp() {
  const theme = useResolvedTheme();
  useSystemThemeSync();
  const { fontSize } = useTerminalFontSize();
  const composerOpen = useComposerStore((s) => s.open);
  const { terminalId, cwd, shown, ended } = useQuickTerminalSession();
  const pane = useRef<InteractivePaneHandle>(null);
  const terminalBox = useRef<HTMLDivElement>(null);
  useQuickTerminalEscape(terminalId, terminalBox);
  useReportTerminalInUse(GLOBAL_TERMINALS_KEY, shown ? terminalId : null);

  useEffect(() => {
    if (shown && !composerOpen) pane.current?.focus();
  }, [shown, composerOpen, terminalId]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <AppToaster theme={theme} dockInset={0} />
      <QuickTerminalHeader label={LABEL} terminalId={terminalId} cwd={cwd} shown={shown} onGone={ended} />
      <div ref={terminalBox} className="flex min-h-0 flex-1 flex-col bg-[var(--terminal-bg)]">
        {terminalId && (
          <InteractivePane
            key={terminalId}
            ref={pane}
            terminalId={terminalId}
            visible={shown}
            fontSize={fontSize}
            cwd={cwd}
            onExit={() => {
              ended();
              void HideQuickTerminal();
            }}
          />
        )}
      </div>
      {terminalId &&
        (composerOpen ? (
          <TerminalComposer
            key={terminalId}
            terminalId={terminalId}
            historyKey={HISTORY_KEY}
            projectName={GLOBAL_TERMINALS_KEY}
            shown={shown}
            focused
            targetLabel={LABEL}
            terminals={[{ id: terminalId, label: LABEL }]}
            cwd={cwd}
            fontSize={fontSize}
            canFork={false}
            onFork={noop}
            canForkCopy={false}
            onForkCopy={noop}
            onSubmit={(input, now) => pane.current?.submitInput(input, now) ?? false}
            onFocusTerminal={() => pane.current?.focus()}
            onRunInDuplicates={noop}
            onOpenMemorySession={noop}
            onDetachMemory={noop}
          />
        ) : (
          <ComposerReopenBar targetLabel={LABEL} fontSize={fontSize} />
        ))}
    </div>
  );
}
