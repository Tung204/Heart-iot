import { isSyntheticDataSource } from '@heart-iot/contracts';
import { formatDateVi } from '../common/local-date';
import type { TelemetryRow } from '../database/schema';
import { insightHeartRate, localDateKey } from './insights';

const QUALITY_LABELS: Record<string, string> = {
  valid: 'Tốt',
  poor_signal: 'Tín hiệu kém',
  not_worn: 'Không đeo',
  sensor_error: 'Lỗi cảm biến',
};

type Cell = { value: string | number; fontWeight?: 'bold'; backgroundColor?: string } | null;
const head = (value: string): Cell => ({ value, fontWeight: 'bold', backgroundColor: '#D9F2E9' });
const cell = (value: string | number | null | undefined): Cell =>
  value === null || value === undefined ? null : { value };

/** Tệp Excel cho gia đình: trang đầu mỗi ngày một dòng, trang sau là từng lần đo. */
export async function measurementWorkbook(input: {
  displayName: string;
  timezone: string;
  from: Date;
  to: Date;
  rows: TelemetryRow[];
}): Promise<Buffer> {
  // Thư viện chỉ có bản ESM.
  const { default: writeXlsxFile } = await import('write-excel-file/node');
  const { displayName, timezone, from, to, rows } = input;
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const measured = rows.filter((row): row is TelemetryRow & { measuredAt: Date } => row.measuredAt !== null);
  const byDay = new Map<string, TelemetryRow[]>();
  for (const row of measured) {
    const day = localDateKey(row.measuredAt, timezone);
    const list = byDay.get(day);
    if (list) list.push(row);
    else byDay.set(day, [row]);
  }
  const synthetic = rows.some((row) => isSyntheticDataSource(row.source));
  const period = `${formatDateVi(localDateKey(from, timezone))} – ${formatDateVi(localDateKey(to, timezone))}`;

  return writeXlsxFile([
    {
      sheet: 'Theo ngày',
      columns: [{ width: 16 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }],
      data: [
        [{ value: `Số đo của ${displayName}`, fontWeight: 'bold' }],
        [cell(`Từ ${period}`)],
        ...(synthetic ? [[cell('Có dữ liệu mô phỏng, không phải số đo thật')]] : []),
        [],
        ['Ngày', 'Trung bình', 'Thấp nhất', 'Cao nhất', 'Số lần đo'].map(head),
        ...[...byDay].map(([day, list]) => {
          const heart = insightHeartRate(list);
          return [cell(formatDateVi(day)), cell(heart && Math.round(heart.avg)), cell(heart?.min), cell(heart?.max), cell(list.length)];
        }),
        [],
        [cell('Nhịp tim tính bằng nhịp/phút.')],
      ],
    },
    {
      sheet: 'Từng lần đo',
      columns: [{ width: 13 }, { width: 9 }, { width: 11 }, { width: 14 }, { width: 9 }, { width: 14 }],
      stickyRowsCount: 1,
      data: [
        ['Ngày', 'Giờ', 'Nhịp tim', 'Tín hiệu', 'Pin (%)', 'Nguồn'].map(head),
        ...measured.map((row) => [
          cell(formatDateVi(localDateKey(row.measuredAt, timezone))),
          cell(clock.format(row.measuredAt)),
          cell(row.metrics.heart_rate_bpm),
          cell(QUALITY_LABELS[row.quality.heart_rate] ?? row.quality.heart_rate),
          cell(row.batteryPercent),
          cell(isSyntheticDataSource(row.source) ? 'Mô phỏng' : 'Vòng đeo'),
        ]),
      ],
    },
  ]).toBuffer();
}
