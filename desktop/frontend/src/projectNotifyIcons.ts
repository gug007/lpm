import { Bell, BellMinus, BellOff } from "lucide-react";
import type { ProjectNotifyLevel } from "./projectNotify";

// One picture per level, the same in the project menu, its row and Settings.
export const LEVEL_ICON: Record<ProjectNotifyLevel, typeof Bell> = { all: Bell, waiting: BellMinus, off: BellOff };
