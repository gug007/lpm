import { create, type StoreApi, type UseBoundStore } from "zustand";
import { toast } from "../../notifications/toast";
import type { MachineCommands } from "./machineCommands";

export type VoiceEngineStatus = "checking" | "installed" | "not-installed" | "installing" | "uninstalling";

/** What an install tells while it runs (kokoro_install.rs, phonon.rs). */
export interface VoiceEngineProgress {
  percent: number;
  /** The download is unpacked, which moves no number. */
  unpacking: boolean;
}

interface VoiceEngineState {
  status: Map<MachineCommands, VoiceEngineStatus>;
  /** This computer's install, while one runs. */
  progress: VoiceEngineProgress | null;
}

/** A free voice that reads on the machine itself, once it's installed there. */
export interface VoiceEngine {
  useEngine: UseBoundStore<StoreApi<VoiceEngineState>>;
  /** Asks the machine whether it's there, unless it's being installed or removed.
   *  What's known stays shown meanwhile: another window may have changed it. */
  check: (commands: MachineCommands) => Promise<void>;
  /** True once it's installed on the machine; a failure is toasted. */
  install: (commands: MachineCommands) => Promise<boolean>;
  /** True once it's removed from the machine; a failure is toasted. */
  uninstall: (commands: MachineCommands) => Promise<boolean>;
}

/** "Installing… 38%", or what it does once everything has arrived. */
export function installingWords(progress: VoiceEngineProgress | null): string {
  if (!progress) return "Installing…";
  return progress.unpacking ? "Setting it up…" : `Downloading… ${progress.percent}%`;
}

// Each machine's status is kept outside its Settings row: an install runs for
// minutes, and a row shown again while it does (Settings reopened, the engine
// switched and back) must go on saying so instead of offering a second one.
// Two installs into one place fail each other.
export function createVoiceEngine(on: {
  installed: (commands: MachineCommands) => Promise<boolean>;
  install: (commands: MachineCommands) => Promise<void>;
  uninstall: (commands: MachineCommands) => Promise<void>;
}): VoiceEngine {
  const useEngine = create<VoiceEngineState>(() => ({ status: new Map(), progress: null }));
  const statusOf = (commands: MachineCommands) => useEngine.getState().status.get(commands);
  const put = (commands: MachineCommands, status: VoiceEngineStatus) =>
    useEngine.setState((state) => ({ status: new Map(state.status).set(commands, status) }));
  // Counts installs and removals, so an answer from before one is dropped.
  let changes = 0;
  const asking = new Set<MachineCommands>();
  const changing = (commands: MachineCommands) => {
    const status = statusOf(commands);
    return status === "installing" || status === "uninstalling";
  };

  const change = async (
    commands: MachineCommands,
    during: "installing" | "uninstalling",
    run: (commands: MachineCommands) => Promise<void>,
    failed: string,
  ): Promise<boolean> => {
    if (changing(commands)) return false;
    const installing = during === "installing";
    changes++;
    useEngine.setState({ progress: null });
    put(commands, during);
    try {
      await run(commands);
      put(commands, installing ? "installed" : "not-installed");
      return true;
    } catch (err) {
      toast.error(`${failed}: ${err}`);
      put(commands, installing ? "not-installed" : "installed");
      return false;
    } finally {
      if (useEngine.getState().progress) useEngine.setState({ progress: null });
    }
  };

  return {
    useEngine,
    check: async (commands) => {
      if (changing(commands) || asking.has(commands)) return;
      const before = changes;
      asking.add(commands);
      if (!statusOf(commands)) put(commands, "checking");
      const installed = await on.installed(commands).catch(() => false);
      asking.delete(commands);
      const status = installed ? "installed" : "not-installed";
      if (before === changes && statusOf(commands) !== status) put(commands, status);
    },
    install: (commands) => change(commands, "installing", on.install, "Install failed"),
    uninstall: (commands) => change(commands, "uninstalling", on.uninstall, "Uninstall failed"),
  };
}
