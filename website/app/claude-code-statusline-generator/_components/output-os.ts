import { OS_NAMES, type DesktopOs } from "@/lib/downloads";
import { detectedOs, usePlatform } from "@/lib/use-platform";

export type Os = DesktopOs;

export const OS_LIST = (["macos", "linux", "windows"] as const).map((id) => ({
  id,
  label: OS_NAMES[id],
}));

export const JQ_INSTALL: Record<Os, string> = {
  macos: "brew install jq",
  linux: "sudo apt install jq",
  windows: "winget install jqlang.jq",
};

export const TERMINAL_NAME: Record<Os, string> = {
  macos: "a terminal",
  linux: "a terminal",
  windows: "Git Bash",
};

export const useDetectedOs = (): Os => detectedOs(usePlatform()) ?? "macos";
