import { useEffect } from "react";
import { create } from "zustand";
import {
  GetMcpServer,
  ListMcpServers,
  RemoveMcpServer,
  SaveMcpServer,
  SetMcpServerEnabled,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import type { McpAgent, McpServerForm, McpServerInput, McpServerList } from "../mcpServers";

// Each project's MCP servers as last read, keyed by the project name the Skills
// tab has. Read when the view shows, again when it comes back after a while
// (an agent's own `mcp add` writes the files too), and when lpm changes them
// here, on a phone or on a paired computer.

interface McpServersState {
  byProject: Record<string, McpServerList>;
  // Why a project's list couldn't be read, until it can.
  failed: Record<string, string>;
  load: (project: string) => Promise<McpServerList | null>;
  put: (project: string, list: McpServerList) => void;
}

const FRESH_MS = 10_000;
const inFlight = new Map<string, Promise<McpServerList | null>>();
const readAt = new Map<string, number>();
const readAs = new Map<string, string>();

export const useMcpServersStore = create<McpServersState>((set, get) => ({
  byProject: {},
  failed: {},
  load: (project) => {
    const pending = inFlight.get(project);
    if (pending) return pending;
    const run = (ListMcpServers(project) as Promise<McpServerList>)
      .then((list) => {
        get().put(project, list);
        return list;
      })
      .catch((err) => {
        set((s) => ({ failed: { ...s.failed, [project]: String(err).replace(/^Error:\s*/, "") } }));
        return null;
      })
      .finally(() => inFlight.delete(project));
    inFlight.set(project, run);
    return run;
  },
  put: (project, list) => {
    readAt.set(project, Date.now());
    if (get().failed[project] !== undefined) {
      set((s) => {
        const { [project]: _, ...failed } = s.failed;
        return { failed };
      });
    }
    const text = JSON.stringify(list);
    if (readAs.get(project) === text) return;
    readAs.set(project, text);
    set((s) => ({ byProject: { ...s.byProject, [project]: list } }));
  },
}));

export function useMcpServers(project: string, active: boolean): McpServerList | null {
  const list = useMcpServersStore((s) => s.byProject[project] ?? null);
  useEffect(() => {
    if (active && Date.now() - (readAt.get(project) ?? 0) > FRESH_MS) {
      void useMcpServersStore.getState().load(project);
    }
  }, [project, active]);
  return list;
}

export function useMcpServersFailure(project: string): string | null {
  return useMcpServersStore((s) => s.failed[project] ?? null);
}

// Any change can touch the global servers every project lists, so all read again.
function refresh() {
  const { byProject, load } = useMcpServersStore.getState();
  for (const name of Object.keys(byProject)) void load(name);
}

const offChanged = EventsOn("mcp-servers-changed", refresh);

import.meta.hot?.dispose(() => {
  if (typeof offChanged === "function") offChanged();
});

async function apply(project: string, call: Promise<unknown>): Promise<McpServerList> {
  const list = (await call) as McpServerList;
  useMcpServersStore.getState().put(project, list);
  return list;
}

export function getMcpServer(project: string, key: string): Promise<McpServerForm> {
  return GetMcpServer(project, key) as Promise<McpServerForm>;
}

export function saveMcpServer(project: string, server: McpServerInput) {
  return apply(project, SaveMcpServer(project, server));
}

export function removeMcpServer(project: string, key: string, base: Record<string, string>) {
  return apply(project, RemoveMcpServer(project, key, base));
}

export function setMcpServerEnabled(project: string, key: string, on: boolean, agent: McpAgent | null = null) {
  return apply(project, SetMcpServerEnabled(project, key, on, agent));
}

export function reloadMcpServers(project: string) {
  return useMcpServersStore.getState().load(project);
}
