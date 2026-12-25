import type { Settings } from "../../store/settings";
import { terminalThemeLabel } from "../../terminal-themes";
import { fitsAppearance, terminalThemeChoiceOf, themeModePatch } from "../../terminalThemeChoice";
import { useAppearanceOf } from "../../theme";

// Under the app's theme while the terminals are on one that doesn't fit it, with
// the way to have them follow.
export function TerminalThemeFit({
  settings,
  update,
}: {
  settings: Settings;
  update: (patch: Partial<Settings>) => Promise<void>;
}) {
  const showing = useAppearanceOf(settings.theme);
  const choice = terminalThemeChoiceOf(settings);
  if (choice.mode === "follow" || fitsAppearance(choice.theme, showing)) return null;
  return (
    <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
      Terminals stay on {terminalThemeLabel(choice.theme)}.{" "}
      <button
        type="button"
        onClick={() => void update(themeModePatch(choice, "follow", showing))}
        className="ml-1 rounded font-medium text-[var(--accent-green-text)] outline-none hover:underline focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60"
      >
        Make them follow the app
      </button>
    </p>
  );
}
