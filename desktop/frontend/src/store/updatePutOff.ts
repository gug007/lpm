import { useEffect, useState } from "react";
import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../localJson";

// The sidebar's update offer, put away: for a day, or for one version. Settings
// and Check for Updates go on offering it.
export interface UpdatePutOff {
  // In ms since the epoch.
  until: number;
  skipped: string;
}

const KEY = "lpm-update-put-off";
const DAY_MS = 24 * 60 * 60 * 1000;
const NONE: UpdatePutOff = { until: 0, skipped: "" };

function accept(value: unknown): UpdatePutOff | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { until, skipped } = value as Partial<UpdatePutOff>;
  return { until: typeof until === "number" ? until : 0, skipped: typeof skipped === "string" ? skipped : "" };
}

export const useUpdatePutOff = create<UpdatePutOff>(() => readLocalJson(KEY, accept, NONE));

function keep(next: UpdatePutOff): void {
  useUpdatePutOff.setState(next);
  writeLocalJson(KEY, next);
}

export const remindTomorrow = (): void => keep({ ...useUpdatePutOff.getState(), until: Date.now() + DAY_MS });

export const skipVersion = (version: string): void => keep({ until: 0, skipped: version });

export const offerAgain = (): void => keep(NONE);

/** Whether the offer of `version` stays out of the sidebar for now. A clock set
 *  back can't keep it away for longer than the day asked for. */
export function isPutOff({ until, skipped }: UpdatePutOff, version: string, now: number): boolean {
  if (version && skipped === version) return true;
  return until > now && until - now <= DAY_MS;
}

/** `isPutOff`, which ends by itself once the day is over. */
export function useIsPutOff(version: string): boolean {
  const putOff = useUpdatePutOff();
  const [, setEnded] = useState(0);
  const { until } = putOff;
  useEffect(() => {
    const left = until - Date.now();
    if (left <= 0) return;
    const timer = window.setTimeout(() => setEnded((n) => n + 1), left);
    return () => window.clearTimeout(timer);
  }, [until]);
  return isPutOff(putOff, version, Date.now());
}
