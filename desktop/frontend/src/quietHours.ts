// Settings › Notifications › Quiet hours: two times of day between which this
// computer's sounds and banners wait. quiethours/window.rs reads it the same way.

export interface QuietHours {
  on: boolean;
  from: string;
  to: string;
}

export const DEFAULT_QUIET_HOURS: QuietHours = { on: false, from: "22:00", to: "08:00" };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isTime = (value: unknown): value is string => typeof value === "string" && TIME.test(value);

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** When the quiet `now` falls in ends; null when it isn't quiet. A start that
 *  is also the end is no quiet at all. */
export function quietEnd(hours: QuietHours | undefined, now = new Date()): Date | null {
  if (!hours?.on || hours.from === hours.to) return null;
  const [from, to] = [minutes(hours.from), minutes(hours.to)];
  const at = now.getHours() * 60 + now.getMinutes();
  if (from < to ? at < from || at >= to : at < from && at >= to) return null;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + (at < to ? 0 : 1), 0, to);
}

export function normalizeQuietHours(raw: unknown): QuietHours {
  const { on, from, to } = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    on: on === true,
    from: isTime(from) ? from : DEFAULT_QUIET_HOURS.from,
    to: isTime(to) ? to : DEFAULT_QUIET_HOURS.to,
  };
}
