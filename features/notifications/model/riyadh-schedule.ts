export type ScheduleResult =
  | { ok: true; mode: "immediate" | "scheduled"; scheduledAt: Date }
  | { ok: false; error: "INVALID_SCHEDULE" | "PAST_SCHEDULE" };

export function parseRiyadhSchedule(dateValue: string, hourValue: string, minuteValue: string, now = new Date()): ScheduleResult {
  const date = dateValue.trim();
  const hour = hourValue.trim();
  const minute = minuteValue.trim();
  if (!date && !hour && !minute) return { ok: true, mode: "immediate", scheduledAt: now };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match || !/^(?:[01]\d|2[0-3])$/.test(hour) || !/^[0-5]\d$/.test(minute)) return { ok: false, error: "INVALID_SCHEDULE" };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100) return { ok: false, error: "INVALID_SCHEDULE" };
  const calendarDay = new Date(Date.UTC(year, month - 1, day));
  if (calendarDay.getUTCFullYear() !== year || calendarDay.getUTCMonth() + 1 !== month || calendarDay.getUTCDate() !== day) return { ok: false, error: "INVALID_SCHEDULE" };
  const scheduledAt = new Date(Date.UTC(year, month - 1, day, Number(hour) - 3, Number(minute)));
  if (scheduledAt <= now) return { ok: false, error: "PAST_SCHEDULE" };
  return { ok: true, mode: "scheduled", scheduledAt };
}
