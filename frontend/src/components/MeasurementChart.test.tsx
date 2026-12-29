import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { MeasurementSeriesPoint } from '@heart-iot/contracts/measurements';
import { MeasurementChart } from './MeasurementChart';

const RANGE = { from: '2026-11-14T00:00:00.000Z', to: '2026-11-14T06:00:00.000Z' };

function point(minute: number, avgBpm: number, spread = 0): MeasurementSeriesPoint {
  const from = Date.parse(RANGE.from) + minute * 60_000;
  return {
    from: new Date(from).toISOString(),
    to: new Date(from + 5 * 60_000).toISOString(),
    avgBpm,
    minBpm: avgBpm - spread,
    maxBpm: avgBpm + spread,
    validSamples: 20,
  };
}

describe('MeasurementChart', () => {
  it('điện thoại thấy đủ cả khoảng: vẽ vừa khung, không cuộn, giữ trục số và hai nhãn giờ', () => {
    const frame = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
    try {
      const { container } = render(
        <MeasurementChart points={[point(0, 72), point(355, 78)]} bucketSeconds={300} gaps={[]} range={RANGE} />,
      );
      expect(container.querySelector('svg')!.getAttribute('viewBox')).toMatch(/^0 0 320 /);
      const last = Number(container.querySelectorAll('circle')[1]!.getAttribute('cx'));
      expect(last).toBeGreaterThan(290);
      expect(last).toBeLessThan(320);
      // Ba mốc nhịp tim và hai nhãn giờ ở hai đầu.
      expect(container.querySelectorAll('.measure-chart__tick')).toHaveLength(5);
    } finally {
      frame.mockRestore();
    }
  });

  it('hình có tên nêu đúng thấp nhất và cao nhất', () => {
    render(
      <MeasurementChart
        points={[point(0, 72, 3), point(5, 78, 12)]}
        bucketSeconds={300}
        gaps={[]}
        range={RANGE}
      />,
    );
    expect(
      screen.getByRole('img', { name: /thấp nhất 66, cao nhất 90 nhịp\/phút/ }),
    ).toBeInTheDocument();
  });

  it('không kẻ đường qua khoảng mất dữ liệu: mỗi đoạn liền nhau là một đường riêng (FR-05)', () => {
    const { container } = render(
      <MeasurementChart
        points={[point(0, 70), point(5, 71), point(10, 72), point(200, 80), point(205, 82), point(300, 75)]}
        bucketSeconds={300}
        gaps={[
          { from: '2026-11-14T00:15:00.000Z', to: '2026-11-14T03:20:00.000Z', reason: 'no_data' },
        ]}
        range={RANGE}
      />,
    );
    const lines = [...container.querySelectorAll('polyline')];
    expect(lines.map((line) => line.getAttribute('points')!.split(' ').length)).toEqual([3, 2]);
    // Một ô lẻ loi vẫn thấy được dưới dạng điểm.
    expect(container.querySelectorAll('circle')).toHaveLength(1);
    expect(container.querySelectorAll('rect.measure-chart__gap')).toHaveLength(1);
    expect(screen.getByText(/Chỗ gạch chéo là lúc không có dữ liệu/)).toBeInTheDocument();
  });

  it('không có lần đo hợp lệ: nói bằng chữ, không vẽ điểm giả', () => {
    const { container } = render(
      <MeasurementChart points={[]} bucketSeconds={300} gaps={[]} range={RANGE} />,
    );
    expect(screen.getByText('Chưa có lần đo nhịp tim hợp lệ')).toBeInTheDocument();
    expect(container.querySelectorAll('polyline, polygon, circle')).toHaveLength(0);
  });
});
