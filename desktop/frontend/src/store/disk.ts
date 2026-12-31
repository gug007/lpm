import { create } from "zustand";
import { checking } from "./diskChecking";
import { choices } from "./diskChoices";
import { cleaning } from "./diskCleaning";
import { UNSEEN, type DiskState } from "./diskState";

export { canGoAlone, isCleaning, type PickMemory } from "./diskState";

/** What the Disk space page knows and does, on one computer at a time. */
export const useDisk = create<DiskState>((set, get) => ({
  machine: "",
  ...UNSEEN,
  again: [],
  lastOpen: false,
  automaticFirst: false,
  asking: null,
  run: null,
  pages: 0,
  watched: 0,
  ...checking(set, get),
  ...choices(set, get),
  ...cleaning(set, get),
}));
