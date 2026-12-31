import { GetPlatform, GetVersion, SetClipboardText } from "../bridge/commands";
import { formatDiagnosticsReport, getDiagnosticSurface, reportError } from "./diagnostics";

async function readEnvironment() {
  const [version, platform] = await Promise.all([
    GetVersion().catch(() => "dev"),
    GetPlatform().catch(() => navigator.platform),
  ]);
  return {
    version: String(version || "dev"),
    platform: String(platform || navigator.platform),
    surface: getDiagnosticSurface(),
    userAgent: navigator.userAgent,
    viewport: `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}`,
    theme: document.documentElement.getAttribute("data-theme") || "unknown",
  };
}

/** Copies a crash with what lpm knows about it, home folder names and
 *  credentials taken out. False when it couldn't be copied. */
export async function copyErrorReport(error: Error, componentStack?: string): Promise<boolean> {
  try {
    await SetClipboardText(formatDiagnosticsReport({ error, componentStack, environment: await readEnvironment() }));
    return true;
  } catch (cause) {
    reportError("diagnostics.copy_failed", cause);
    return false;
  }
}
