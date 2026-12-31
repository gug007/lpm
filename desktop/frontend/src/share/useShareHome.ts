import { useAppStore } from "../store/app";
import type { HostedShare } from "../store/tabShares";
import { shareHome } from "./shareHome";

export function useShareHome(share: HostedShare | undefined): string {
  return useAppStore((s) => (share ? shareHome(share, s.projects) : ""));
}
