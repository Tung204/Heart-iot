import {
  DEFAULT_INACTIVITY_RULE_CONFIG,
  DEFAULT_CARE_DIGEST_RULE_CONFIG,
  type InactivityRuleConfig,
} from '@heart-iot/contracts/care-rules';
import {
  buildDigestPreview,
  buildWeeklyDigestPreview,
  isWeeklyDigestDue,
  buildInactivityPreview,
  inactivityWindowUtc,
  isDigestDue,
  isInactivityDue,
  localDateTimeToUtc,
  localTimeKey,
  assessInactivity,
  timeOfDayMinutes,
} from '../src/care-rules/care-rule-schedule';
import type { StepSample } from '../src/measurements/steps';

const TZ = 'Asia/Ho_Chi_Minh';
const NOW = new Date('2026-11-20T11:10:00.000Z'); // 18:10 thứ Sáu

function config(overrides: Partial<InactivityRuleConfig> = {}): InactivityRuleConfig {
  return {
    ...DEFAULT_INACTIVITY_RULE_CONFIG,
    weekdays: [...DEFAULT_INACTIVITY_RULE_CONFIG.weekdays],
    enabled: true,
    ...overrides,
  };
}

const WINDOW = { from: new Date('2026-11-20T02:00:00.000Z'), to: new Date('2026-11-20T11:00:00.000Z') };
const OPTIONS = {
  minSteps: 50,
  intervalSeconds: 15,
  assignmentStartedAt: new Map([['a', new Date('2026-11-01T00:00:00.000Z')]]),
};

/** Mẫu mỗi 5 phút trong khung 09:00–18:00; `minute` tính từ 09:00. */
function samples(
  steps: (minute: number) => number,
  options: { worn?: (minute: number) => boolean; include?: (minute: number) => boolean } = {},
): StepSample[] {
  const rows: StepSample[] = [];
  for (let minute = 0; minute <= 540; minute += 5) {
    if (options.include && !options.include(minute)) continue;
    rows.push({
      assignmentId: 'a',
      bootId: 'boot-1',
      measuredAt: new Date(WINDOW.from.getTime() + minute * 60_000),
      uptimeMs: 30 * 3_600_000 + minute * 60_000,
      metrics: { heart_rate_bpm: 70, steps_since_boot: 1000 + steps(minute) },
      quality: {
        heart_rate: options.worn && !options.worn(minute) ? 'not_worn' : 'valid',
        motion: 'valid',
      },
    });
  }
  return rows;
}

describe('Lịch quy tắc chăm sóc — hàm thuần', () => {
  it('tính giờ/khung theo timezone và cửa sổ grace', () => {
    expect(localTimeKey(NOW, TZ)).toBe('18:10');
    expect(timeOfDayMinutes('09:30')).toBe(570);
    expect(localDateTimeToUtc('2026-11-20', '18:00', TZ).toISOString()).toBe(
      '2026-11-20T11:00:00.000Z',
    );
    const window = inactivityWindowUtc(config(), '2026-11-20', TZ);
    expect(window.from.toISOString()).toBe('2026-11-20T02:00:00.000Z');
    expect(window.to.toISOString()).toBe('2026-11-20T11:00:00.000Z');

    expect(isInactivityDue(config({ weekdays: [5] }), NOW, TZ)).toBe(true);
    expect(
      isInactivityDue(config({ weekdays: [5] }), new Date('2026-11-20T11:30:00Z'), TZ),
    ).toBe(true); // đúng biên 18:30
    expect(
      isInactivityDue(config({ weekdays: [5] }), new Date('2026-11-20T11:31:00Z'), TZ),
    ).toBe(false);
    expect(
      isInactivityDue(config({ weekdays: [6] }), NOW, TZ),
    ).toBe(false);
    expect(isInactivityDue(config({ enabled: false }), NOW, TZ)).toBe(false);
  });

  it('bản tin chỉ tới giờ cấu hình, không phụ thuộc ngày', () => {
    expect(isDigestDue({ ...DEFAULT_CARE_DIGEST_RULE_CONFIG, enabled: true }, NOW, TZ)).toBe(
      false,
    );
    expect(
      isDigestDue(
        { ...DEFAULT_CARE_DIGEST_RULE_CONFIG, enabled: true },
        new Date('2026-11-20T13:00:00Z'),
        TZ,
      ),
    ).toBe(true);
  });

  it('bản tin tuần chỉ tới giờ vào đúng thứ đã chọn, theo giờ hồ sơ', () => {
    const weekly = { enabled: true, weekday: 7, time: '20:00' };
    // 22/11/2026 là Chủ nhật; 13:00Z = 20:00 giờ Việt Nam.
    expect(isWeeklyDigestDue(weekly, new Date('2026-11-22T12:59:00Z'), TZ)).toBe(false);
    expect(isWeeklyDigestDue(weekly, new Date('2026-11-22T13:00:00Z'), TZ)).toBe(true);
    // 17:00Z Chủ nhật đã là thứ Hai ở Việt Nam.
    expect(isWeeklyDigestDue(weekly, new Date('2026-11-22T17:00:00Z'), TZ)).toBe(false);
    expect(isWeeklyDigestDue({ ...weekly, enabled: false }, new Date('2026-11-22T13:00:00Z'), TZ)).toBe(false);

    const preview = buildWeeklyDigestPreview(weekly, NOW, TZ);
    expect(preview.days.filter((day) => day.applies).map((day) => day.date)).toEqual(['2026-11-22']);
  });

  it('nhắc khi đeo máy đủ mà đi ít; không nhắc khi đã đi đủ', () => {
    expect(assessInactivity(samples(() => 0), WINDOW, OPTIONS)).toEqual({ kind: 'inactive', steps: 0 });
    expect(assessInactivity(samples((minute) => minute), WINDOW, OPTIONS)).toEqual({ kind: 'enough_steps' });
  });

  it('tháo máy cả buổi rồi đeo lại trước giờ kiểm: không phải là ngồi yên (FR-17)', () => {
    const rows = samples(() => 0, { worn: (minute) => minute < 60 || minute > 500 });
    expect(assessInactivity(rows, WINDOW, OPTIONS)).toEqual({ kind: 'not_worn' });
    const nowOff = samples(() => 0, { worn: (minute) => minute < 530 });
    expect(assessInactivity(nowOff, WINDOW, OPTIONS)).toEqual({ kind: 'not_worn' });
  });

  it('mất mạng 2 giờ trong lúc đi bộ: bộ đếm vẫn cho thấy đã đi đủ, không nhắc nhầm', () => {
    const rows = samples((minute) => (minute > 250 ? 400 : 0), {
      include: (minute) => minute < 200 || minute > 320,
    });
    expect(assessInactivity(rows, WINDOW, OPTIONS)).toEqual({ kind: 'enough_steps' });
  });

  it('gần như không có dữ liệu thì không kết luận gì', () => {
    expect(assessInactivity([], WINDOW, OPTIONS)).toEqual({ kind: 'no_data' });
    const few = samples(() => 0, { include: (minute) => minute > 520 });
    expect(assessInactivity(few, WINDOW, OPTIONS)).toEqual({ kind: 'no_data' });
  });

  it('preview đủ 7 ngày và phản ánh trạng thái tắt/bật, không dự đoán dữ liệu', () => {
    const inactivity = buildInactivityPreview(config({ weekdays: [5] }), NOW, TZ);
    expect(inactivity.days).toHaveLength(7);
    expect(inactivity.days[0]).toMatchObject({ date: '2026-11-20', time: '18:00', applies: true });
    expect(inactivity.days[1]).toMatchObject({ date: '2026-11-21', applies: false });
    expect(inactivity.disclaimer).toContain('không phải dự đoán sức khỏe');

    const digest = buildDigestPreview(
      { enabled: false, time: '20:00' },
      NOW,
      TZ,
    );
    expect(digest.days.every((day) => day.applies === false && day.time === '20:00')).toBe(true);
  });
});
