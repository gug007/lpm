import { useCallback, useEffect, useRef, useState } from "react";
import { EventsOn } from "../../../bridge/runtime";
import type { TemplateUse } from "../../templateUse";
import type { TemplateCommands } from "./templateCommands";

export interface TemplateUseRead {
  // Null until read, and for a machine whose lpm can't say.
  use: TemplateUse | null;
  loading: boolean;
  reload: () => Promise<void>;
}

// Which of a machine's projects use a template, read again as any config changes.
export function useTemplateUse(templates: TemplateCommands, name: string | null): TemplateUseRead {
  const [read, setRead] = useState<{ name: string; use: TemplateUse | null } | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (name === null) return;
    const mine = ++latest.current;
    const use = await templates.use(name).catch(() => null);
    if (mine === latest.current) setRead({ name, use });
  }, [templates, name]);

  useEffect(() => {
    if (name === null) return;
    void reload();
    const stops = ["projects-changed", "templates-changed"].map((event) => EventsOn(event, () => void reload()));
    return () => {
      latest.current++;
      stops.forEach((stop) => stop());
    };
  }, [reload, name]);

  const mine = read !== null && read.name === name;
  return { use: mine ? read.use : null, loading: name !== null && !mine, reload };
}
