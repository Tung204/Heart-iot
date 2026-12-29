const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone);
  if (cached) return cached;
  const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  let created: Intl.DateTimeFormat;
  try {
    created = new Intl.DateTimeFormat('en-GB', { ...options, timeZone });
  } catch {
    // Timezone không hợp lệ: dùng giờ máy, giống `todayInTimeZone`.
    created = new Intl.DateTimeFormat('en-GB', options);
  }
  formatters.set(timeZone, created);
  return created;
}

/** Số phút từ 00:00 theo múi giờ hồ sơ (0–1439). */
export function minutesOfDay(iso: string, timeZone: string): number {
  return clockToMinutes(formatter(timeZone).format(new Date(iso)));
}

/** `HH:MM` → số phút từ 00:00. */
export function clockToMinutes(clock: string): number {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  return hours * 60 + minutes;
}

export function minutesToClock(minutes: number): string {
  const total = Math.max(0, Math.min(1439, Math.round(minutes)));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
