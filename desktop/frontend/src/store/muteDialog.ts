import { create } from "zustand";
import type { NotifyTarget } from "../projectNotifyActions";

export interface MuteRequest extends NotifyTarget {
  label: string;
}

interface MuteDialogState {
  request: MuteRequest | null;
  open: (request: MuteRequest) => void;
  close: () => void;
}

// The window's one Custom mute dialog, opened from any project's menu.
export const useMuteDialog = create<MuteDialogState>((set) => ({
  request: null,
  open: (request) => set({ request }),
  close: () => set({ request: null }),
}));
