import { describe, expect, it } from 'vitest';
import { automaticOverdueMinutes, overdueMinutesOf } from '@heart-iot/contracts/reminders';
import { formatMinutes, isEvening, lastNightDate, occurrenceTiming } from './timing';

const TZ = 'Asia/Ho_Chi_Minh';
/** Giờ Việt Nam ngày 28/12/2026. */
const at = (clock: string) => Date.parse(`2026-12-28T${clock}:00+07:00`);
const occurrence = (
  time: string,
  overrides: { times?: string[]; overdueAfterMinutes?: number | null; status?: 'pending' | 'done' | 'skipped' } = {},
) => ({
  status: overrides.status ?? ('pending' as const),
  time,
  reminder: {
    times: overrides.times ?? [time],
    overdueAfterMinutes: overrides.overdueAfterMinutes ?? null,
  },
});

describe('mốc tự động theo số lần trong ngày', () => {
  it.each([
    [['08:00'], 120],
    [['08:00', '20:00'], 60],
    [['06:00', '10:00', '14:00', '18:00', '22:00'], 60],
    [['08:00', '11:59'], 30],
    // Khoảng ngắn nhất nằm qua nửa đêm.
    [['00:30', '23:00'], 30],
  ])('%j → %i phút', (times, minutes) => {
    expect(automaticOverdueMinutes(times)).toBe(minutes);
  });

  it('gia đình đặt riêng thì theo gia đình', () => {
    expect(overdueMinutesOf({ times: ['08:00'], overdueAfterMinutes: 15 })).toBe(15);
    expect(overdueMinutesOf({ times: ['08:00'], overdueAfterMinutes: null })).toBe(120);
  });
});

describe('occurrenceTiming', () => {
  it('chưa tới giờ → không nhãn; tới giờ → due; quá mốc tự động → overdue', () => {
    const once = occurrence('08:00');
    expect(occurrenceTiming(once, '2026-12-28', TZ, at('07:59'))).toBeNull();
    expect(occurrenceTiming(once, '2026-12-28', TZ, at('08:00'))).toBe('due');
    expect(occurrenceTiming(once, '2026-12-28', TZ, at('09:59'))).toBe('due');
    expect(occurrenceTiming(once, '2026-12-28', TZ, at('10:00'))).toBe('overdue');
  });

  it('mốc đặt riêng thay mốc tự động', () => {
    const strict = occurrence('08:00', { overdueAfterMinutes: 15 });
    expect(occurrenceTiming(strict, '2026-12-28', TZ, at('08:14'))).toBe('due');
    expect(occurrenceTiming(strict, '2026-12-28', TZ, at('08:15'))).toBe('overdue');
  });

  it('đã làm hoặc bỏ qua thì không còn nhãn', () => {
    for (const status of ['done', 'skipped'] as const) {
      expect(occurrenceTiming(occurrence('08:00', { status }), '2026-12-28', TZ, at('12:00'))).toBeNull();
    }
  });

  it('tính theo giờ nơi người được theo dõi, không theo giờ máy', () => {
    // 10:40 ở Việt Nam là 12:40 ở Nhật.
    expect(occurrenceTiming(occurrence('11:00'), '2026-12-28', TZ, at('10:40'))).toBeNull();
    expect(occurrenceTiming(occurrence('11:00'), '2026-12-28', 'Asia/Tokyo', at('10:40'))).toBe('due');
  });

  it('qua nửa đêm vẫn tính tiếp từ giờ nhắc hôm trước', () => {
    const night = occurrence('23:00');
    expect(occurrenceTiming(night, '2026-12-27', TZ, at('00:30'))).toBe('due');
    expect(occurrenceTiming(night, '2026-12-27', TZ, at('01:00'))).toBe('overdue');
    expect(occurrenceTiming(night, '2026-12-27', TZ, at('08:00'))).toBe('overdue');
    expect(occurrenceTiming(night, '2026-12-29', TZ, at('23:30'))).toBeNull();
  });
});

describe('việc tối qua', () => {
  it('nhắc từ nửa đêm tới trước trưa, theo giờ nơi người được theo dõi', () => {
    expect(lastNightDate(TZ, at('00:00'))).toBe('2026-12-27');
    expect(lastNightDate(TZ, at('11:59'))).toBe('2026-12-27');
    expect(lastNightDate(TZ, at('12:00'))).toBeNull();
    // 10:30 ở Việt Nam đã là 12:30 ở Nhật.
    expect(lastNightDate('Asia/Tokyo', at('10:30'))).toBeNull();
    expect(lastNightDate(TZ, Date.parse('2027-01-01T07:00:00+07:00'))).toBe('2026-12-31');
  });

  it('buổi tối tính từ 18:00', () => {
    expect(isEvening('17:59')).toBe(false);
    expect(isEvening('18:00')).toBe(true);
  });
});

describe('formatMinutes', () => {
  it('đọc được bằng lời', () => {
    expect([15, 60, 90, 120].map(formatMinutes)).toEqual(['15 phút', '1 giờ', '1 giờ 30 phút', '2 giờ']);
  });
});
