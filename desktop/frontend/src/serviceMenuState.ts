import type { GlyphState } from "./components/StateGlyph";
import { serviceCrashed, serviceExitShort, serviceExitText } from "./serviceExit";
import { readyLabel } from "./serviceReadyState";
import type { ServiceInfo } from "./types";

export type StateTone = "muted" | "amber" | "red";

/** A service's state as the Start menu shows it, the same as its tab does. */
export interface ServiceMenuState {
  glyph: GlyphState;
  /** Started, whether or not it is ready yet, and not ended. */
  live: boolean;
  /** "starting", "waiting for api", "exit 1"; none while it simply runs. */
  text?: string;
  title?: string;
  tone: StateTone;
}

const READY: Record<string, { glyph: GlyphState; tone: StateTone }> = {
  waiting: { glyph: "stopped", tone: "muted" },
  starting: { glyph: "starting", tone: "amber" },
  notReady: { glyph: "error", tone: "red" },
};

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Null for a service that hasn't been started. */
export function serviceMenuState(started: ServiceInfo | undefined): ServiceMenuState | null {
  if (!started) return null;
  if (started.exited) {
    const title = `${started.name} ${serviceExitText(started)}`;
    if (started.restarting) return { glyph: "starting", live: false, text: "starting again", title, tone: "amber" };
    const crashed = serviceCrashed(started);
    return {
      glyph: crashed ? "crashed" : "stopped",
      live: false,
      text: serviceExitShort(started),
      title,
      tone: crashed ? "red" : "muted",
    };
  }
  const held = readyLabel(started);
  const look = started.readiness && READY[started.readiness];
  if (!held || !look) return { glyph: "running", live: true, tone: "muted" };
  return { ...look, live: true, text: lowerFirst(held.text), title: held.title };
}

/** A started profile's light: green only while every one of its services is up. */
export function profileMenuState(services: readonly string[], started: ReadonlyMap<string, ServiceInfo>): {
  glyph: GlyphState;
  title: string;
} {
  const states = services.map((name) => serviceMenuState(started.get(name)));
  if (states.some((s) => s?.glyph === "crashed")) return { glyph: "crashed", title: "A service crashed" };
  if (states.some((s) => s?.glyph === "error")) return { glyph: "error", title: "A service isn't ready" };
  if (states.every((s) => s?.glyph === "running")) return { glyph: "running", title: "Running" };
  const pending = states.some((s) => s?.glyph === "starting" || (s?.live && s.glyph === "stopped"));
  return pending ? { glyph: "starting", title: "Starting" } : { glyph: "stopped", title: "Not every service is running" };
}
