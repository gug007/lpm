import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { DetachedApp } from "./DetachedApp";
import { loadSettings } from "./store/settings";
import { loadTerminals } from "./terminals";
import { findKeptPages } from "./keptPages";
import { loadGroups } from "./store/groups";
import { hydrateComposerActions } from "./store/composerActions";
import { applySettingsOutsideStore } from "./settingsEffects";
import { shareSettingsWithOtherWindows } from "./settingsWindows";
import { hydrateAppStore } from "./store/app";
import { initTTSEvents } from "./store/tts";
import { followAutoReadTabs } from "./tts/autoReadTabs";
import { initPauseForDictation } from "./tts/pauseForDictation";
import { watchVoiceChange } from "./tts/voiceChange";
import { initVoiceOffer } from "./tts/voiceOffer";
import { useGeneratorsStore } from "./store/generators";
import { useWorkStatusesStore } from "./store/workStatuses";
import { useAccountsStore } from "./store/accounts";
import { useClaudePoolStore } from "./store/claudePool";
import { queryClient } from "./queryClient";
import { IS_QUICK_TERMINAL_WINDOW, MIRROR_PROJECT } from "./mirror";
import { QuickTerminalApp } from "./components/quick-terminal/QuickTerminalApp";
import { initMenuEditEvents } from "./menuEdit";
import { initScrollbarFade } from "./scrollbarFade";
import { installBackTab } from "./backTab";
import { installShortcutTrap } from "./shortcutTrap";
import { applyPlatformClass } from "./platform";
import { AppRecovery } from "./components/AppRecovery";
import { LinkContextMenu } from "./components/LinkContextMenu";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import {
  initializeDiagnostics,
  logDiagnostic,
  normalizeError,
  reportError,
} from "./diagnostics";
import { initCrashReports } from "./crashReports";
import { setInterfaceDown } from "./interfaceDown";
import { initStorageFullNotice } from "./storageFullNotice";
import "./styles/globals.css";
import { initSendLater } from "./store/sendLater";
import { initTodos } from "./store/todos";
import { initInterfaceSize } from "./interfaceSize";
import { initInterfaceSizeMenu } from "./interfaceSizeMenu";
import { initPageAway } from "./pageAway";

const detachedProject = MIRROR_PROJECT;
const surface = detachedProject ? "detached" : IS_QUICK_TERMINAL_WINDOW ? "quick-terminal" : "main";
const root = createRoot(document.getElementById("root")!);

applyPlatformClass();
initPageAway();
installBackTab();
installShortcutTrap();
initScrollbarFade();
initMenuEditEvents();
initializeDiagnostics(surface);
initCrashReports();
initStorageFullNotice();
initInterfaceSize();
if (surface === "main") initInterfaceSizeMenu();

function reloadWindow() {
  window.location.reload();
}

function renderApplication() {
  root.render(
    <StrictMode>
      <ErrorBoundary
        scope={`${surface}.root`}
        onCatch={() => setInterfaceDown(true)}
        fallback={({ error, componentStack, reset }) => (
          <AppRecovery
            error={error}
            componentStack={componentStack}
            onRetry={() => {
              setInterfaceDown(false);
              reset();
            }}
            onReload={reloadWindow}
          />
        )}
      >
        <QueryClientProvider client={queryClient}>
          {detachedProject ? (
            <DetachedApp projectName={detachedProject} />
          ) : IS_QUICK_TERMINAL_WINDOW ? (
            <QuickTerminalApp />
          ) : (
            <App />
          )}
          <LinkContextMenu />
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}

function renderStartupFailure(error: Error) {
  root.render(
    <StrictMode>
      <AppRecovery
        error={error}
        onRetry={reloadWindow}
        retryLabel="Reload window"
      />
    </StrictMode>,
  );
}

async function startApplication() {
  logDiagnostic(
    "info",
    "app.bootstrap_started",
    "Application bootstrap started",
  );
  try {
    const [settings, , groups] = await Promise.all([
      loadSettings(),
      loadTerminals(),
      loadGroups().catch((err) => {
        reportError("sidebar.folders_unread", err);
        return null;
      }),
      hydrateComposerActions(),
      surface === "main" ? findKeptPages() : null,
    ]);
    applySettingsOutsideStore(settings);
    shareSettingsWithOtherWindows();
    hydrateAppStore(groups);
    useGeneratorsStore.getState().hydrate();
    useWorkStatusesStore.getState().hydrate();
    useAccountsStore.getState().hydrate();
    void useClaudePoolStore.getState().hydrate();
    void initSendLater();
    void initTodos();
    initTTSEvents();
    initPauseForDictation();
    followAutoReadTabs();
    initVoiceOffer();
    watchVoiceChange();
    logDiagnostic(
      "info",
      "app.bootstrap_completed",
      "Application bootstrap completed",
    );
    renderApplication();
  } catch (cause) {
    const error = normalizeError(cause);
    reportError("app.bootstrap_failed", error);
    renderStartupFailure(error);
  }
}

void startApplication();
