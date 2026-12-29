import {
  measurementSeriesResponseSchema,
  measurementsResponseSchema,
  type MeasurementSeriesResponse,
  type MeasurementsResponse,
} from '@heart-iot/contracts/measurements';
import { API_BASE, apiRequest, parseResponse } from '../../lib/api';

export interface MeasurementsParams {
  from: string;
  to: string;
  cursor?: string;
  limit?: number;
}

/** GET /subjects/:id/measurements/series — nhịp tim đã gộp ô, dùng cho mọi biểu đồ. */
export async function fetchMeasurementSeries(
  subjectId: string,
  params: { from: string; to: string; points?: number },
  signal?: AbortSignal,
): Promise<MeasurementSeriesResponse> {
  const search = new URLSearchParams({ from: params.from, to: params.to });
  if (params.points) search.set('points', String(params.points));
  const data = await apiRequest<unknown>(
    `/subjects/${subjectId}/measurements/series?${search.toString()}`,
    { signal },
  );
  return parseResponse(measurementSeriesResponseSchema, data);
}

/** GET /subjects/:id/measurements — từng lần đo, mới nhất trước (phân trang cursor). */
export async function fetchMeasurements(
  subjectId: string,
  params: MeasurementsParams,
  signal?: AbortSignal,
): Promise<MeasurementsResponse> {
  const search = new URLSearchParams({ from: params.from, to: params.to, order: 'desc' });
  if (params.cursor) search.set('cursor', params.cursor);
  if (params.limit) search.set('limit', String(params.limit));
  const data = await apiRequest<unknown>(
    `/subjects/${subjectId}/measurements?${search.toString()}`,
    { signal },
  );
  return parseResponse(measurementsResponseSchema, data);
}

/**
 * URL tải Excel — dùng thẻ <a> cùng nguồn nên cookie phiên được gửi theo.
 * Server kiểm quyền history như endpoint JSON.
 */
export function exportExcelUrl(subjectId: string, from: string, to: string): string {
  const search = new URLSearchParams({ from, to });
  return `${API_BASE}/subjects/${subjectId}/export.xlsx?${search.toString()}`;
}
