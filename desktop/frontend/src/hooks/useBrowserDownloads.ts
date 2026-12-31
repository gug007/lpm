import { useEffect } from "react";
import { watchBrowserDownloads } from "../browserDownloads";

/** Toasts for the files the browser tabs' pages download. */
export function useBrowserDownloads(): void {
  useEffect(() => watchBrowserDownloads(), []);
}
