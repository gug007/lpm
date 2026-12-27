/** How long a turn has to run, in seconds, before its finish makes a sound. The
 *  same choices are in sound.rs. */
export const DONE_SOUND_AFTER = [
  { seconds: 30, label: "30 seconds" },
  { seconds: 60, label: "1 minute" },
  { seconds: 300, label: "5 minutes" },
] as const;

export function normalizeDoneSoundAfter(value: unknown): number | undefined {
  return DONE_SOUND_AFTER.find((choice) => choice.seconds === value)?.seconds;
}
