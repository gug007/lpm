import { useSettingsStore } from "../../store/settings";
import { terminalFontStack } from "../terminal-utils";
import { lineSeverity } from "../terminal/logSeverity";
import type { PageTones } from "./pageTones";

/** The last lines of a service's log, each on one line of its own. */
export function ServiceTail({ service, lines, tones }: { service: string; lines: string[]; tones: PageTones }) {
  const fontFamily = terminalFontStack(useSettingsStore((s) => s.terminalFontFamily));
  const colors = { error: tones.logError, warning: tones.logWarning };
  return (
    <div
      role="region"
      aria-label={`The end of ${service}'s log`}
      className={`w-full max-w-[520px] shrink-0 select-text rounded-lg border px-3 py-2 text-left text-[11.5px] leading-[1.65] ${tones.log}`}
      style={{ fontFamily }}
    >
      {lines.map((line, i) => {
        const severity = lineSeverity(line);
        return (
          <div key={i} title={line} className={`truncate whitespace-pre ${severity ? colors[severity] : ""}`}>
            {line}
          </div>
        );
      })}
    </div>
  );
}
