import { useEffect, useMemo, useState } from "react";
import { PeerSettingsGet } from "../../../../bridge/commands";
import { listedMachines } from "../../../jobsMachines";
import { settingsFromFile, useSettingsStore } from "../../../store/settings";
import type { JobHost } from "./useJobHost";

const FALLBACK = "claude";

// The agent a run with none picked uses, as jobs.rs resolves it: the default
// agent set on the computers the job runs on. Null while that isn't known, or
// when they don't agree.
export function useJobDefaultAgent(open: boolean, machine: JobHost, machines: string[]): string | null {
  const local = useSettingsStore((s) => s.aiCli) || FALLBACK;
  const [found, setFound] = useState<Record<string, string>>({});
  const { host, myId, choices } = machine;

  // Each computer as its slug, "" for this one, null for one out of reach.
  const runsOn = useMemo(() => {
    const listed = listedMachines(machines);
    if (listed.length === 0) return [host ?? ""];
    return listed.map((id) => {
      if (id === myId) return "";
      const choice = choices.find((c) => c.id === id);
      return choice?.connected && choice.slug ? choice.slug : null;
    });
  }, [machines, host, myId, choices]);
  const asked = runsOn.filter(Boolean).join("\n");

  useEffect(() => {
    if (!open || !asked) return;
    setFound({});
    let live = true;
    for (const slug of asked.split("\n")) {
      PeerSettingsGet(slug).then(
        (value) => {
          if (live) setFound((f) => ({ ...f, [slug]: settingsFromFile(value).aiCli || FALLBACK }));
        },
        () => {},
      );
    }
    return () => {
      live = false;
    };
  }, [open, asked]);

  const agents = new Set(runsOn.map((slug) => (slug === null ? null : slug ? (found[slug] ?? null) : local)));
  return agents.size === 1 ? [...agents][0] : null;
}
