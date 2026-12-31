import { useEffect, useRef } from "react";
import { useAppStore } from "../store/app";

/** Closes a menu once a row in it, or anything else, shows another page. */
export function useCloseOnLeave(onClose: () => void): void {
  const page = useAppStore((s) => `${s.view}:${s.settingsTab}:${s.settingsMachine ?? ""}`);
  const opened = useRef(page);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (page === opened.current) return;
    opened.current = page;
    close.current();
  }, [page]);
}
