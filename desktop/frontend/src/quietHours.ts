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

export function normalizeQuietHours(raw: unknown): QuietHours {
  const { on, from, to } = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    on: on === true,
    from: isTime(from) ? from : DEFAULT_QUIET_HOURS.from,
    to: isTime(to) ? to : DEFAULT_QUIET_HOURS.to,
  };
}
