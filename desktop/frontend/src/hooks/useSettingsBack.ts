import { useEffect, useRef } from "react";
import type { PageBack } from "../components/ui/PageHeader";
import { backToSettings } from "../settingsVisit";
import type { View } from "../store/app";
import { useSettingsReturn } from "../store/settingsReturn";

/** Where a page of the app leads back to: Settings, when its search opened the
 *  page, else `back`. Leaving the page any other way ends the visit. */
export function useSettingsBack(view: View, shown: boolean, back: PageBack): PageBack {
  const visiting = useSettingsReturn((s) => s.visiting === view);
  const leaving = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!shown) return;
    window.clearTimeout(leaving.current);
    return () => {
      // A moment later: StrictMode takes the page away and puts it right back.
      leaving.current = window.setTimeout(() => {
        if (useSettingsReturn.getState().visiting === view) useSettingsReturn.setState({ visiting: null });
      });
    };
  }, [view, shown]);
  if (!visiting) return back;
  return {
    label: "Settings",
    onClick: () => {
      back.onClick();
      backToSettings();
    },
  };
}
