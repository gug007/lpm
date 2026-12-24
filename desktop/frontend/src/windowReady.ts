import { DrainPendingJobTasks } from "../bridge/commands";

// Tells lpm this page is listening, and again each time it asks: it asks while
// it hasn't heard (windowready.rs). Call it once the listeners are there.
export function reportWindowReady(): () => void {
  const report = () => void DrainPendingJobTasks().catch(() => {});
  window.addEventListener("lpm-window-ready", report);
  report();
  return () => window.removeEventListener("lpm-window-ready", report);
}
