import { computeGaps, gapThresholdMs } from '../src/measurements/gaps';
import { countSteps, stepNotes, type StepSample } from '../src/measurements/steps';

/** Quy tắc đếm bước dùng chung (docs/04) và định nghĩa "khoảng thiếu". Hàm thuần. */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const D1 = new Date('2026-12-01T17:00:00.000Z'); // 00:00 ngày 02/12 giờ Việt Nam
const D2 = new Date(D1.getTime() + 24 * HOUR);
const D3 = new Date(D2.getTime() + 24 * HOUR);
const DAY_ONE = { key: 'd1', from: D1, to: D2 };
const DAY_TWO = { key: 'd2', from: D2, to: D3 };
const OPTIONS = {
  intervalSeconds: 15,
  assignmentStartedAt: new Map([
    ['a', new Date(D1.getTime() - 100 * HOUR)],
    ['b', new Date(D1.getTime() + 10 * HOUR)],
  ]),
};

/** `at` và `bootAt` tính bằng phút từ đầu ngày thứ nhất. */
function sample(
  at: number,
  steps: number,
  { boot = 'boot-1', bootAt = -6000, assignmentId = 'a', motion = 'valid' as 'valid' | 'sensor_error' } = {},
): StepSample {
  return {
    assignmentId,
    bootId: boot,
    measuredAt: new Date(D1.getTime() + at * MINUTE),
    uptimeMs: (at - bootAt) * MINUTE,
    metrics: { heart_rate_bpm: 70, steps_since_boot: steps },
    quality: { heart_rate: 'valid', motion },
  };
}

/** Gửi đều cả ngày, mỗi 5 phút, để không có khoảng thiếu nào. */
function steadyDay(from: number, to: number, start: number, perSample: number, options = {}) {
  const rows: StepSample[] = [];
  let steps = start;
  for (let at = from; at < to; at += 5) {
    rows.push(sample(at, steps, options));
    steps += perSample;
  }
  return rows;
}

describe('Đếm bước (docs/04)', () => {
  it('đủ dữ liệu cả ngày → cộng đúng và "complete"', () => {
    const [day] = countSteps([DAY_ONE], steadyDay(0, 1440, 200, 3), OPTIONS);
    expect(day).toMatchObject({ total: 287 * 3, completeness: 'complete' });
    expect(stepNotes(day!)).toEqual([]);
  });

  it('ngồi yên cả ngày với dữ liệu đầy đủ là 0 bước thật, không phải "thiếu"', () => {
    const [day] = countSteps([DAY_ONE], steadyDay(0, 1440, 200, 0), OPTIONS);
    expect(day).toMatchObject({ total: 0, completeness: 'complete' });
  });

  it('mất mạng 3 giờ trong ngày: bộ đếm tích lũy vẫn cho đủ số bước', () => {
    const rows = [...steadyDay(0, 600, 0, 2), ...steadyDay(780, 1440, 1500, 2)];
    const [day] = countSteps([DAY_ONE], rows, OPTIONS);
    // 0 → 238 trước khi mất mạng, 1500 khi có lại, cuối ngày 1500 + 131 × 2.
    expect(day).toMatchObject({ total: 1500 + 131 * 2, completeness: 'complete' });
  });

  it('mất mạng bắc qua nửa đêm: không gán bừa cho ngày nào, cả hai ngày "partial"', () => {
    const rows = [
      ...steadyDay(0, 1200, 0, 1), // tới 19:55 ngày một, bộ đếm 239
      ...steadyDay(1500, 2880, 900, 1), // có lại 01:00 ngày hai
    ];
    const [one, two] = countSteps([DAY_ONE, DAY_TWO], rows, OPTIONS);
    expect(one).toMatchObject({ total: 239, completeness: 'partial', unassigned: true });
    expect(two).toMatchObject({ total: 275, completeness: 'partial', unassigned: true });
  });

  it('gửi đều qua nửa đêm thì không mất bước và không bị coi là thiếu', () => {
    const [one, two] = countSteps([DAY_ONE, DAY_TWO], steadyDay(0, 2880, 0, 1), OPTIONS);
    expect(one).toMatchObject({ total: 287, completeness: 'complete' });
    expect(two).toMatchObject({ total: 288, completeness: 'complete' });
  });

  it('khởi động lại trong ngày: bước đi trước mẫu đầu tiên vẫn được tính nhờ uptime', () => {
    const rows = [
      ...steadyDay(0, 600, 0, 1), // tới 09:55, bộ đếm 119
      ...steadyDay(604, 1440, 40, 1, { boot: 'boot-2', bootAt: 598 }),
    ];
    const [day] = countSteps([DAY_ONE], rows, OPTIONS);
    expect(day).toMatchObject({ total: 119 + 40 + 167, completeness: 'complete' });
  });

  it('máy bật từ hôm trước mà mẫu đầu đến muộn: không nhận vơ bộ đếm, đánh dấu partial', () => {
    const [day] = countSteps([DAY_ONE], [sample(600, 5000), sample(601, 5010)], OPTIONS);
    expect(day).toMatchObject({ total: 10, completeness: 'partial', unassigned: true });
  });

  it('không cộng bước của người đeo trước khi máy vừa đổi chủ', () => {
    // Máy bật lúc 08:00, đổi sang hồ sơ này lúc 10:00 (assignment b), mẫu đầu 10:20.
    const rows = [
      sample(620, 3000, { assignmentId: 'b', bootAt: 480 }),
      sample(621, 3020, { assignmentId: 'b', bootAt: 480 }),
    ];
    const [day] = countSteps([DAY_ONE], rows, OPTIONS);
    expect(day).toMatchObject({ total: 20, completeness: 'partial', unassigned: true });
  });

  it('cùng boot nhưng khác lần gán không trừ chéo bộ đếm của nhau', () => {
    const rows = [
      sample(600, 100, { assignmentId: 'a' }),
      sample(605, 900, { assignmentId: 'b', bootAt: -6000 }),
      sample(606, 910, { assignmentId: 'b', bootAt: -6000 }),
    ];
    expect(countSteps([DAY_ONE], rows, OPTIONS)[0]!.total).toBe(10);
  });

  it('bộ đếm giảm giữa chừng: không ra số âm, có ghi chú', () => {
    const rows = [sample(0, 100), sample(1, 140), sample(2, 90), sample(3, 130)];
    const [day] = countSteps([DAY_ONE], rows, OPTIONS);
    expect(day).toMatchObject({ total: 80, reset: true, completeness: 'partial' });
    expect(stepNotes(day!)[0]).toContain('đặt lại');
  });

  it('máy tắt nửa ngày → "partial" với lý do; cảm biến lỗi → "unavailable"', () => {
    const [off] = countSteps([DAY_ONE], steadyDay(0, 720, 0, 1), OPTIONS);
    expect(off).toMatchObject({ total: 143, missing: true, completeness: 'partial' });
    const [broken] = countSteps(
      [DAY_ONE],
      [sample(0, 10, { motion: 'sensor_error' }), sample(5, 90, { motion: 'sensor_error' })],
      OPTIONS,
    );
    expect(broken).toMatchObject({ total: 0, observed: false, completeness: 'unavailable' });
  });
});

describe('Khoảng thiếu dữ liệu', () => {
  const from = D1;
  const at = (seconds: number) => new Date(from.getTime() + seconds * 1000);

  it('thiết bị gửi mỗi 15 giây rớt vài gói tin không thành "khoảng thiếu"', () => {
    expect(gapThresholdMs(15)).toBe(5 * MINUTE);
    expect(computeGaps(from, at(200), 15, [at(0), at(45), at(110), at(200)], 0)).toEqual([]);
  });

  it('mất liền hơn 5 phút mới tính, kể cả đầu và cuối khoảng', () => {
    const gaps = computeGaps(from, at(3000), 15, [at(400), at(415), at(1500)], 0);
    expect(gaps).toEqual([
      { from: from.toISOString(), to: at(400).toISOString(), reason: 'no_data' },
      { from: at(415).toISOString(), to: at(1500).toISOString(), reason: 'no_data' },
      { from: at(1500).toISOString(), to: at(3000).toISOString(), reason: 'no_data' },
    ]);
  });

  it('nhịp gửi thưa (5 phút) thì ngưỡng giãn theo; không có mẫu → một khoảng', () => {
    expect(gapThresholdMs(300)).toBe(20 * MINUTE);
    expect(computeGaps(from, at(600), 15, [], 3)).toEqual([
      { from: from.toISOString(), to: at(600).toISOString(), reason: 'clock_unsynced' },
    ]);
  });
});
