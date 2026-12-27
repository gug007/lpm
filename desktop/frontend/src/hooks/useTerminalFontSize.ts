import { useInterfaceZoom } from "../interfaceZoom";
import { useSettingsStore } from "../store/settings";

export const DEFAULT_TERMINAL_FONT_SIZE = 12;
export const MIN_TERMINAL_FONT_SIZE = 8;
export const MAX_TERMINAL_FONT_SIZE = 24;

export interface UseTerminalFontSizeResult {
  // What to draw terminal text at on the page: the setting, with the interface
  // size taken back out, so the text keeps its own size at any interface size.
  fontSize: number;
}

export function terminalFontSizeOf(value: number | undefined): number {
  return value ?? DEFAULT_TERMINAL_FONT_SIZE;
}

export function steppedTerminalFontSize(fontSize: number, delta: number): number {
  return Math.min(MAX_TERMINAL_FONT_SIZE, Math.max(MIN_TERMINAL_FONT_SIZE, fontSize + delta));
}

export function useTerminalFontSize(): UseTerminalFontSizeResult {
  const fontSize = useSettingsStore((s) => terminalFontSizeOf(s.terminalFontSize));
  const zoom = useInterfaceZoom((s) => s.zoom);
  return { fontSize: fontSize / zoom };
}
