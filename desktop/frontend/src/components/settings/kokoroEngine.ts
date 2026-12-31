import { create } from "zustand";
import { toast } from "../../notifications/toast";
import type { MachineCommands } from "./machineCommands";

export type KokoroStatus = "checking" | "installed" | "not-installed" | "installing" | "uninstalling";

/** What kokoro_install.rs tells while it installs. */
export interface KokoroProgress {
  percent: number;
  /** The download is unpacked, which moves no number. */
  unpacking: boolean;
}

// Each machine's voice engine, kept outside its Settings row: an install runs
// for minutes, and a row shown again while it does (Settings reopened, the
// engine switched and back) must go on saying so instead of offering a second
// one. Two installs into one environment fail each other.
export const useKokoroEngines = create<{
  status: Map<MachineCommands, KokoroStatus>;
  /** This computer's install, while one runs. */
  progress: KokoroProgress | null;
}>(() => ({ status: new Map(), progress: null }));

/** "Installing… 38%", or what it does once everything has arrived. */
export function installingWords(progress: KokoroProgress | null): string {
  if (!progress) return "Installing…";
  return progress.unpacking ? "Setting it up…" : `Downloading… ${progress.percent}%`;
}

const statusOf = (commands: MachineCommands) => useKokoroEngines.getState().status.get(commands);

const changing = (commands: MachineCommands) => {
  const status = statusOf(commands);
  return status === "installing" || status === "uninstalling";
};

function put(commands: MachineCommands, status: KokoroStatus) {
  useKokoroEngines.setState((state) => ({ status: new Map(state.status).set(commands, status) }));
}

/** Asks the machine whether Kokoro is there, unless it's being installed or removed. */
export async function checkKokoro(commands: MachineCommands) {
  if (changing(commands) || statusOf(commands) === "checking") return;
  put(commands, "checking");
  const installed = await commands.kokoroInstalled().catch(() => false);
  if (statusOf(commands) === "checking") put(commands, installed ? "installed" : "not-installed");
}

async function change(
  commands: MachineCommands,
  during: "installing" | "uninstalling",
  run: () => Promise<void>,
  failed: string,
): Promise<boolean> {
  if (changing(commands)) return false;
  const installing = during === "installing";
  put(commands, during);
  try {
    await run();
    put(commands, installing ? "installed" : "not-installed");
    return true;
  } catch (err) {
    toast.error(`${failed}: ${err}`);
    put(commands, installing ? "not-installed" : "installed");
    return false;
  } finally {
    if (useKokoroEngines.getState().progress) useKokoroEngines.setState({ progress: null });
  }
}

/** True once Kokoro is installed on the machine; a failure is toasted. */
export const installKokoro = (commands: MachineCommands) =>
  change(commands, "installing", commands.installKokoro, "Install failed");

/** True once Kokoro is removed from the machine; a failure is toasted. */
export const uninstallKokoro = (commands: MachineCommands) =>
  change(commands, "uninstalling", commands.uninstallKokoro, "Uninstall failed");
