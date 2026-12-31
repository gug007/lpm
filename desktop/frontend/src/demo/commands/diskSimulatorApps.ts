import type { SimulatorApp } from "../../diskApi";
import type { CommandMap } from "../backend";
import { GB } from "./diskMemory";
import { wait } from "../wait";

const icon = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="${color}"/></svg>`)}`;

const app = (id: string, name: string, bytes: number, color: string, project: string | null = null): SimulatorApp => ({
  id: `com.example.${id}`,
  name,
  bytes: bytes * GB,
  icon: icon(color),
  project,
});

const SHOP = (bytes: number) => app("shop", "Shop", bytes, "#4f8cc9", "mobile-app");

const APPS: Record<string, SimulatorApp[]> = {
  "simulator/1": [SHOP(1.9), app("notes", "Field Notes", 0.64, "#5fa777"), app("mail", "Mailroom", 0.21, "#c98a4b")],
  "simulator/3": [SHOP(2.4), app("mail", "Mailroom", 0.38, "#c98a4b")],
  "simulator/4": [SHOP(1.2)],
};

export const diskSimulatorAppCommands: CommandMap = {
  disk_simulator_apps: async ({ item }) => {
    await wait(250);
    return APPS[String(item)] ?? [];
  },
};
