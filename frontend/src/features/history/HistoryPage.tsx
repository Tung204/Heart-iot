import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import type { HeartRateQuality } from '@heart-iot/contracts';
import type {
  MeasurementGap,
  MeasurementSeriesResponse,
  MeasurementsResponse,
} from '@heart-iot/contracts/measurements';
import { Button, ButtonLink } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { MeasurementChart } from '../../components/MeasurementChart';
import { PageHeader } from '../../components/PageHeader';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import {
  clampRangeToHistoryDays,
  formatCompactDateTime,
  formatDateTime,
  formatMoment,
  formatNumber,
  todayInTimeZone,
} from '../../lib/format';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { fetchSubjectStatus } from '../dashboard/api';
import { DailyTrendCard } from '../insights/DailyTrendCard';
import { useInsights } from '../insights/useInsights';
import { useActiveSubject } from '../subjects/selection';
import { useSubjects } from '../subjects/useSubjects';
import { RequestAccessLink } from '../share/RequestAccessLink';
import { exportExcelUrl, fetchMeasurementSeries, fetchMeasurements } from './api';
import '../../styles/health.css';

type RangeKey = '24h' | '7d' | '30d';
type Measurement = MeasurementsResponse['items'][number];

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string; hours: number; days: number }> = [
  { key: '24h', label: '24 giờ', hours: 24, days: 1 },
  { key: '7d', label: '7 ngày', hours: 7 * 24, days: 7 },
  { key: '30d', label: '30 ngày', hours: 30 * 24, days: 30 },
];

const GAP_REASON_LABELS: Record<MeasurementGap['reason'], string> = {
  no_data: 'vòng đeo không gửi',
  clock_unsynced: 'vòng đeo chưa chỉnh giờ',
  quarantined: 'số đo đang chờ kiểm tra',
};

const HR_QUALITY_LABELS: Record<HeartRateQuality, string> = {
  valid: 'tốt',
  poor_signal: 'đeo lỏng hoặc rung',
  not_worn: 'không đeo',
  sensor_error: 'cảm biến lỗi',
};

const PAGE_SIZE = 500;

/** Số dòng hiện thêm mỗi lần bấm — đủ nhỏ để phản hồi dưới ngưỡng INP ở máy yếu. */
const VISIBLE_STEP = 50;

/**
 * Trần số dòng render mỗi lần. "Hiện tất cả" 1.681 dòng từng khoá main thread ~11,6 s
 * trên mobile (QA v2, P1-2). Toàn bộ dữ liệu vẫn xem được bằng CSV.
 */
const MAX_VISIBLE_ROWS = 400;

const INITIAL_VISIBLE_ROWS = 10;

const MINUTE_MS = 60_000;

/** Cùng breakpoint với CSS `.history-cards` trong styles/health.css. */
const COMPACT_VIEWPORT_QUERY = '(max-width: 767px)';

/** Theo dõi breakpoint để chỉ render MỘT biến thể bảng hoặc danh sách. */
function useMediaQuery(query: string): boolean {
  const supportsMediaQuery = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function';

  const [matches, setMatches] = useState(() =>
    supportsMediaQuery() ? window.matchMedia(query).matches : false,
  );

  useEffect(() => {
    if (!supportsMediaQuery()) return;
    const list = window.matchMedia(query);
    const update = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(list.matches);
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);

  return matches;
}

/** Lựa chọn khoảng nằm trong URL (`?days=1|7|30`) để back/forward không mất lựa chọn. */
function rangeKeyFromParam(value: string | null): RangeKey {
  if (value === '7') return '7d';
  if (value === '30') return '30d';
  return '24h';
}

const MeasurementTableRow = memo(function MeasurementTableRow({ item }: { item: Measurement }) {
  return (
    <tr>
      <td>{item.measuredAt ? formatCompactDateTime(item.measuredAt) : 'Không rõ giờ đo'}</td>
      <td>
        {item.heartRateBpm !== null && item.heartRateQuality === 'valid' ? (
          <strong>{item.heartRateBpm} nhịp/phút</strong>
        ) : (
          '—'
        )}
      </td>
      <td>
        {HR_QUALITY_LABELS[item.heartRateQuality]}
        {item.isQuarantined ? ' · đang kiểm tra' : ''}
      </td>
      <td>{item.batteryPercent !== null ? `${item.batteryPercent}%` : 'chưa rõ'}</td>
      <td>
        <span className="history-flags">
          {item.isLate ? <StatusPill tone="warning">Gửi trễ</StatusPill> : null}
          {item.measuredAt === null ? (
            <StatusPill tone="neutral">Không rõ giờ</StatusPill>
          ) : null}
        </span>
      </td>
    </tr>
  );
});

const MeasurementCardItem = memo(function MeasurementCardItem({ item }: { item: Measurement }) {
  return (
    <li className="history-card">
      <div className="history-card__head">
        <p className="history-card__time">
          {item.measuredAt ? formatCompactDateTime(item.measuredAt) : 'Không rõ giờ đo'}
        </p>
        <span className="history-flags">
          {item.isLate ? <StatusPill tone="warning">Gửi trễ</StatusPill> : null}
          {item.measuredAt === null ? <StatusPill tone="neutral">Không rõ giờ</StatusPill> : null}
        </span>
      </div>
      <dl className="history-card__facts">
        <div>
          <dt>Nhịp tim</dt>
          <dd>
            {item.heartRateBpm !== null && item.heartRateQuality === 'valid' ? (
              <strong>{item.heartRateBpm} nhịp/phút</strong>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt>Tình trạng</dt>
          <dd>
            {HR_QUALITY_LABELS[item.heartRateQuality]}
            {item.isQuarantined ? ' · đang kiểm tra' : ''}
          </dd>
        </div>
        <div>
          <dt>Pin</dt>
          <dd>{item.batteryPercent !== null ? `${item.batteryPercent}%` : 'chưa rõ'}</dd>
        </div>
      </dl>
    </li>
  );
});

/**
 * Số giờ (xem 24 giờ) hoặc số ngày có số đo: cả khoảng trừ các lúc trống, khớp với nền vàng trên
 * biểu đồ. Không dùng `coverage.percent` vì số đó đếm lần đo, vòng đo thưa thì thấp dù không trống.
 */
function measuredSpan(series: MeasurementSeriesResponse, days: number): number {
  const unit = days === 1 ? 3_600_000 : 86_400_000;
  const from = new Date(series.coverage.from).getTime();
  const to = new Date(series.coverage.to).getTime();
  const missing = series.gaps.reduce(
    (sum, gap) =>
      sum +
      Math.max(0, Math.min(to, new Date(gap.to).getTime()) - Math.max(from, new Date(gap.from).getTime())),
    0,
  );
  return Math.round(Math.max(0, to - from - missing) / unit);
}

/** Bốn con số trả lời nhanh trước khi xem biểu đồ. Thiếu dữ liệu ghi "—", không ghi 0. */
function HealthTiles({
  subjectId,
  days,
  series,
}: {
  subjectId: string;
  days: number;
  series: MeasurementSeriesResponse | null;
}) {
  const insights = useInsights(subjectId, days === 30 ? 30 : 7);
  const data = insights.isPlaceholderData ? undefined : insights.data;
  const points = series?.points ?? [];
  const samples = points.reduce((sum, point) => sum + point.validSamples, 0);
  const average = samples
    ? Math.round(points.reduce((sum, point) => sum + point.avgBpm * point.validSamples, 0) / samples)
    : null;
  const today = data?.days.at(-1);
  const steps =
    days === 1
      ? today && today.steps.completeness !== 'unavailable'
        ? today.steps.total
        : null
      : data?.days.some((day) => day.steps.completeness !== 'unavailable')
        ? data.summary.totalSteps
        : null;

  return (
    <dl className="tiles" aria-label="Tóm tắt">
      <div className="tile tile--heart">
        <dt>Nhịp tim trung bình</dt>
        <dd>{average === null ? '—' : <>{average}<small>nhịp/phút</small></>}</dd>
      </div>
      <div className="tile tile--heart">
        <dt>Thấp nhất – cao nhất</dt>
        <dd>
          {average === null
            ? '—'
            : `${Math.round(Math.min(...points.map((p) => p.minBpm)))} – ${Math.round(Math.max(...points.map((p) => p.maxBpm)))}`}
        </dd>
      </div>
      <div className="tile">
        <dt>{days === 1 ? 'Bước hôm nay' : `Bước trong ${days} ngày`}</dt>
        <dd>{steps === null ? '—' : formatNumber(steps)}</dd>
      </div>
      <div className="tile">
        <dt>Có số đo</dt>
        <dd>
          {series ? (
            <>
              {formatNumber(measuredSpan(series, days))}
              <small>/ {days === 1 ? '24 giờ' : `${days} ngày`}</small>
            </>
          ) : (
            '—'
          )}
        </dd>
      </div>
    </dl>
  );
}

/** 403 ở lịch sử đo là trạng thái quyền, không phải lỗi kỹ thuật. */
function isForbiddenError(error: unknown): boolean {
  return isApiError(error) && (error.status === 403 || error.code === 'FORBIDDEN');
}

/** Trạng thái quyền dùng chung cho trường hợp biết trước và trường hợp API trả 403. */
function MeasurementsNotShared() {
  return (
    <EmptyState
      title="Bạn chưa được xem số đo"
      description="Bạn vẫn nhận cảnh báo nếu được cho phép."
      action={<RequestAccessLink />}
    />
  );
}

/**
 * /app/overview — Sức khỏe: số chính, biểu đồ, từng ngày, rồi từng lần đo, trong khoảng 24h/7 ngày/30 ngày (giới hạn theo quyền).
 * - Bộ lọc khoảng nằm trong URL; quay lại trang vẫn giữ lựa chọn.
 * - from/to (và tệp Excel) clamp theo historyDays + sharedFrom; server vẫn là chốt quyền.
 * - Biểu đồ SVG có nhãn trục; bảng/danh sách là phương án thay thế, một biến thể
 *   theo breakpoint. Đánh dấu khoảng thiếu, mẫu nhận trễ, đồng hồ chưa đồng bộ.
 * - Không có dữ liệu → ghi rõ "Chưa có dữ liệu", không hiện số 0 giả.
 * - Cửa sổ thời gian cố định theo lần chọn khoảng: không refetch/reset mỗi phút.
 */
export function HistoryPage() {
  const subjects = useSubjects();
  const activeSubject = useActiveSubject(subjects.data);
  const [searchParams, setSearchParams] = useSearchParams();
  const rangeKey = rangeKeyFromParam(searchParams.get('days'));
  const [visibleRows, setVisibleRows] = useState(INITIAL_VISIBLE_ROWS);
  const isCompactViewport = useMediaQuery(COMPACT_VIEWPORT_QUERY);

  // "Bây giờ" chỉ dùng cho nhãn/gợi ý và trạng thái nút theo thời gian — KHÔNG đưa
  // vào queryKey. Trước đây mỗi phút `now` đổi làm from/to đổi, useInfiniteQuery bỏ
  // toàn bộ pages đã tải và refetch ~112 kB/phút cho mỗi tab đang mở (QA v2, P1-1).
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Mốc cửa sổ dữ liệu: chỉ đổi khi người dùng chọn khoảng khác hoặc bấm
  // "Cập nhật khoảng". Nhờ vậy `from`/`to` (và queryKey) ổn định, trang đã tải
  // không bị mất khi đồng hồ chạy tiếp.
  const [rangeAnchor, setRangeAnchor] = useState(() => Date.now());

  const rangeOption = RANGE_OPTIONS.find((option) => option.key === rangeKey) ?? RANGE_OPTIONS[0]!;
  const historyDays = activeSubject?.permissions.historyDays ?? 1;
  // Link cũ thiếu `canViewMeasurements` được hiểu là `true` (server đã chuẩn hóa).
  const canViewMeasurements = activeSubject
    ? activeSubject.permissions.canViewMeasurements !== false
    : true;
  const maxHours = historyDays * 24;
  // Người thân mới accept: dữ liệu chỉ được xem từ `sharedFrom`, không phải toàn bộ 24 giờ.
  const sharedFromMs =
    activeSubject?.role === 'caregiver' && activeSubject.sharedFrom
      ? new Date(activeSubject.sharedFrom).getTime()
      : null;
  const clampedHours = Math.min(rangeOption.hours, Math.max(24, maxHours));
  const { from, to } = useMemo(
    () =>
      clampRangeToHistoryDays(
        rangeAnchor - clampedHours * 3600 * 1000,
        rangeAnchor,
        historyDays,
        sharedFromMs,
      ),
    [rangeAnchor, clampedHours, historyDays, sharedFromMs],
  );

  // Đổi khoảng bằng back/forward (URL) hoặc đổi hồ sơ thì quay về 10 dòng đầu và
  // lấy mốc "bây giờ" mới. Bỏ qua lần chạy đầu để không đổi from/to ngay sau mount.
  const skipFirstRangeEffect = useRef(true);
  useEffect(() => {
    if (skipFirstRangeEffect.current) {
      skipFirstRangeEffect.current = false;
      return;
    }
    setRangeAnchor(Date.now());
    setVisibleRows(INITIAL_VISIBLE_ROWS);
  }, [rangeKey]);

  useEffect(() => {
    setVisibleRows(INITIAL_VISIBLE_ROWS);
  }, [activeSubject?.id]);

  const measurements = useInfiniteQuery({
    queryKey: activeSubject
      ? queryKeys.measurements(activeSubject.id, { from, to })
      : ['subjects', 'none', 'measurements', from, to],
    queryFn: ({ signal, pageParam }) =>
      activeSubject
        ? fetchMeasurements(
            activeSubject.id,
            { from, to, cursor: pageParam, limit: PAGE_SIZE },
            signal,
          )
        : null,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled: Boolean(activeSubject) && canViewMeasurements,
    staleTime: 30_000,
    // Lịch sử là ảnh chụp theo khoảng, không phải bảng realtime: không refetch định kỳ
    // và không tải lại cả 4 trang khi quay lại tab. Người dùng bấm "Cập nhật khoảng".
    refetchOnWindowFocus: false,
  });

  // Biểu đồ, độ phủ và khoảng thiếu đi riêng với bảng: bảng chỉ tải từng trang nên
  // không đủ để vẽ cả khoảng 7 hay 30 ngày.
  const series = useQuery({
    queryKey: activeSubject
      ? [...queryKeys.measurements(activeSubject.id, { from, to }), 'series']
      : ['subjects', 'none', 'measurements', from, to, 'series'],
    queryFn: ({ signal }) =>
      activeSubject ? fetchMeasurementSeries(activeSubject.id, { from, to, points: 360 }, signal) : null,
    enabled: Boolean(activeSubject) && canViewMeasurements,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const selectRange = (key: RangeKey) => {
    const option = RANGE_OPTIONS.find((item) => item.key === key) ?? RANGE_OPTIONS[0]!;
    setRangeAnchor(Date.now());
    setVisibleRows(INITIAL_VISIBLE_ROWS);
    // push (không replace) để nút Back của trình duyệt trả lại khoảng đã xem trước đó.
    const next = new URLSearchParams(searchParams);
    next.set('days', String(option.days));
    setSearchParams(next);
  };

  const refreshWindow = () => {
    setRangeAnchor(Date.now());
    setVisibleRows(INITIAL_VISIBLE_ROWS);
  };

  const pages = measurements.data?.pages;
  const items = useMemo(() => (pages ?? []).flatMap((page) => page?.items ?? []), [pages]);
  // Object mới mỗi render sẽ vô hiệu hoá memo của MeasurementChart.
  const chartRange = useMemo(
    () => ({ from: new Date(from).toISOString(), to: new Date(to).toISOString() }),
    [from, to],
  );

  const coverage = pages?.[0]?.coverage;
  const observedCount = coverage?.observedCount ?? items.length;
  const gaps = pages?.[0]?.gaps ?? [];
  const unsynced = pages?.[0]?.excludedUnsyncedCount ?? 0;

  const isClamped = clampedHours < rangeOption.hours;
  const isShareClamped =
    sharedFromMs !== null && rangeAnchor - clampedHours * 3600 * 1000 < sharedFromMs;
  const visibleLimit = Math.min(visibleRows, MAX_VISIBLE_ROWS);
  const visibleItems = useMemo(() => items.slice(0, visibleLimit), [items, visibleLimit]);
  const hasHiddenRows = items.length > visibleItems.length;
  const isCappedByWindow = hasHiddenRows && visibleLimit >= MAX_VISIBLE_ROWS;
  // Một nút duy nhất: trước hết mở thêm dòng đã tải, khi đã hết dòng cục bộ mới
  // tải trang tiếp theo từ máy chủ. Tránh hai nút “Hiện thêm”/“Tải thêm” cạnh nhau.
  const canRevealMore = hasHiddenRows && visibleLimit < MAX_VISIBLE_ROWS;
  const canFetchMore =
    !canRevealMore && visibleLimit >= items.length && measurements.hasNextPage;
  const loadMore = () => {
    if (canRevealMore) {
      setVisibleRows((count) => Math.min(count + VISIBLE_STEP, MAX_VISIBLE_ROWS));
      return;
    }
    if (!canFetchMore) return;
    void measurements.fetchNextPage().then(() => {
      setVisibleRows((count) => Math.min(count + VISIBLE_STEP, MAX_VISIBLE_ROWS));
    });
  };
  const loadMoreLabel = canRevealMore
    ? `Hiện thêm ${Math.min(VISIBLE_STEP, items.length - visibleItems.length)} dòng`
    : measurements.isFetchingNextPage
      ? 'Đang tải…'
      : 'Hiện thêm';
  const measurementsForbidden = measurements.isError && isForbiddenError(measurements.error);
  /** Không có gì để tải về hay in thì không bày hai nút đó. */
  const nothingMeasured = measurements.isSuccess && items.length === 0;
  const historyDisabled = RANGE_OPTIONS.filter((option) => option.hours > maxHours);

  // Khoảng đang xem trống: tìm lần đo gần nhất để chỉ thẳng tới khoảng có số đo.
  const status = useQuery({
    queryKey: activeSubject ? queryKeys.subjectStatus(activeSubject.id) : ['subjects', 'none', 'status'],
    queryFn: ({ signal }) => (activeSubject ? fetchSubjectStatus(activeSubject.id, signal) : null),
    enabled: Boolean(activeSubject) && canViewMeasurements && nothingMeasured,
    staleTime: 30_000,
  });
  const lastMeasuredAt =
    status.data?.devices
      .map((device) => device.lastMeasuredAt)
      .filter((value) => value !== null)
      .sort()
      .at(-1) ?? null;
  const lastIsOlder =
    lastMeasuredAt !== null &&
    new Date(lastMeasuredAt).getTime() < now - rangeOption.hours * 3600 * 1000;
  const widerRange = lastIsOlder
    ? RANGE_OPTIONS.find((option) => {
        const start = now - option.hours * 3600 * 1000;
        return (
          option.hours > rangeOption.hours &&
          option.hours <= maxHours &&
          (sharedFromMs === null || start >= sharedFromMs) &&
          new Date(lastMeasuredAt).getTime() >= start
        );
      })
    : undefined;

  if (subjects.isPending) {
    return (
      <div className="stack health-page">
        <PageHeader title="Sức khỏe" />
        <PageLoader label="Đang tải…" />
      </div>
    );
  }

  if (subjects.isError) {
    return (
      <div className="stack health-page">
        <PageHeader title="Sức khỏe" />
        <ErrorState
          title="Không tải được danh sách người thân"
          message={getApiErrorMessage(subjects.error)}
          onRetry={() => void subjects.refetch()}
          headingLevel={2}
        />
      </div>
    );
  }

  if (!activeSubject) {
    return (
      <div className="stack health-page">
        <PageHeader title="Sức khỏe" />
        <EmptyState
          art="user"
          title="Chưa có ai để theo dõi"
          description="Thêm người thân để bắt đầu xem số đo."
          action={<ButtonLink to="/app/subjects">Thêm người</ButtonLink>}
        />
      </div>
    );
  }

  if (activeSubject && !canViewMeasurements) {
    return (
      <div className="stack health-page">
        <PageHeader title="Sức khỏe" />
        <MeasurementsNotShared />
      </div>
    );
  }

  return (
    <div className="stack health-page">
      <PageHeader
        title="Sức khỏe"
        tabs={
          measurementsForbidden ? null : (
            <div className="history-toolbar">
            <div className="segments" role="group" aria-label="Chọn khoảng thời gian">
              {RANGE_OPTIONS.map((option) => {
                const allowedByHistory = option.hours <= maxHours;
                // Khoảng đầy đủ bắt đầu trước mốc chia sẻ thì không xem được trọn vẹn:
                // disable kèm giải thích thay vì để người dùng gặp lỗi 403.
                const allowedByShare =
                  sharedFromMs === null || now - option.hours * 3600 * 1000 >= sharedFromMs;
                const allowed = allowedByHistory && allowedByShare;
                const isSelected = rangeKey === option.key;
                const disabledReason = !allowedByHistory
                  ? `Quyền chỉ cho xem ${historyDays} ngày`
                  : `Chỉ xem được dữ liệu từ ${activeSubject?.sharedFrom ? formatDateTime(activeSubject.sharedFrom) : 'mốc chia sẻ quyền'} — khoảng ${option.label} bắt đầu trước mốc này`;
                return (
                  <button
                    key={option.key}
                    type="button"
                    className={`segments__item${isSelected ? ' is-active' : ''}`}
                    aria-pressed={isSelected}
                    disabled={!allowed && !isSelected}
                    title={allowed ? undefined : disabledReason}
                    onClick={() => selectRange(option.key)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <button type="button" className="icon-button" aria-label="Cập nhật" title="Cập nhật" onClick={refreshWindow}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2.3 6.7M20 5v6h-6" />
              </svg>
            </button>
            {series.data?.source === 'synthetic' ? (
              <StatusPill tone="sand">Dữ liệu mô phỏng</StatusPill>
            ) : null}
            </div>
          )
        }
        actions={
          measurementsForbidden || nothingMeasured ? null : (
            <>
              <a
                className="button button--secondary button--md"
                href={exportExcelUrl(activeSubject.id, from, to)}
                download
              >
                Tải Excel
              </a>
              <ButtonLink
                to={`/app/history/report?${new URLSearchParams({
                  // Bác sĩ cần thấy vài ngày: đang xem 24 giờ thì phiếu lấy 7 ngày.
                  from: todayInTimeZone(
                    activeSubject.timezone,
                    new Date(Math.min(new Date(from).getTime(), Date.now() - 6 * 86_400_000)),
                  ),
                  to: todayInTimeZone(activeSubject.timezone, new Date(to)),
                }).toString()}`}
              >
                Phiếu đi khám
              </ButtonLink>
            </>
          )
        }
      />

      {isClamped && !measurementsForbidden ? (
        <p className="history-limit">
          Bạn được xem {clampedHours / 24} ngày gần nhất.
        </p>
      ) : null}

      {isShareClamped && activeSubject?.sharedFrom && !measurementsForbidden ? (
        <p className="history-limit">
          Bạn xem được từ {formatDateTime(activeSubject.sharedFrom)}, lúc được mời.
        </p>
      ) : null}

      {historyDisabled.length > 0 && !measurementsForbidden ? (
        <p className="history-limit">
          Bạn được xem {historyDays} ngày gần nhất.
        </p>
      ) : null}

      {measurements.isPending ? (
        <PageLoader label="Đang tải dữ liệu đo…" />
      ) : measurements.isError ? (
        measurementsForbidden ? (
          <MeasurementsNotShared />
        ) : (
          <ErrorState
            title="Không tải được dữ liệu đo"
            message={getApiErrorMessage(measurements.error)}
            onRetry={() => void measurements.refetch()}
            headingLevel={2}
          />
        )
      ) : items.length === 0 ? (
          <EmptyState
            art="heart"
            title={lastIsOlder ? `${rangeOption.label} qua chưa có số đo` : 'Chưa có số đo'}
            description={
              unsynced > 0
                ? `Có ${unsynced} lần đo nhưng vòng đeo chưa chỉnh giờ nên không xếp được theo thời gian.`
                : lastMeasuredAt
                  ? `Lần đo gần nhất: ${formatMoment(lastMeasuredAt, activeSubject.timezone)}.`
                  : 'Vòng đeo chưa gửi gì trong khoảng này.'
            }
            action={
              <>
                {widerRange ? (
                  <Button onClick={() => selectRange(widerRange.key)}>Xem {widerRange.label}</Button>
                ) : null}
                <ButtonLink to="/app/devices" variant={widerRange ? 'secondary' : 'primary'}>
                  Kiểm tra vòng đeo
                </ButtonLink>
              </>
            }
          />
      ) : (
        <>
          <HealthTiles subjectId={activeSubject.id} days={rangeOption.days} series={series.data ?? null} />
          {series.data ? (
            <MeasurementChart
              points={series.data.points}
              bucketSeconds={series.data.bucketSeconds}
              gaps={series.data.gaps}
              range={chartRange}
            />
          ) : series.isError ? (
            <ErrorState
              title="Chưa tải được biểu đồ"
              message={getApiErrorMessage(series.error)}
              onRetry={() => void series.refetch()}
              headingLevel={2}
            />
          ) : (
            <PageLoader label="Đang tải biểu đồ…" />
          )}

          {rangeOption.days >= 7 && !isShareClamped && !isClamped ? (
            <DailyTrendCard subjectId={activeSubject.id} days={rangeOption.days === 30 ? 30 : 7} />
          ) : null}

          {activeSubject.role === 'owner' || activeSubject.permissions.canViewAi ? (
            <Link
              to={`/app/assistant?q=${encodeURIComponent(`Nhịp tim ${rangeOption.days > 1 ? `${rangeOption.days} ngày qua` : 'hôm nay'} thế nào?`)}`}
              state={{ send: true }}
              className="more-link"
            >
              Nhờ trợ lý giải thích số đo này
            </Link>
          ) : null}
          <details className="more">
            <summary>
              Từng lần đo <small>{formatNumber(observedCount)} lần</small>
            </summary>
            <div className="history-raw">
              {gaps.length > 0 ? (
                <div>
                  <h2 className="history-h2">Lúc không có số đo</h2>
                  <ul className="history-gaps">
                    {gaps.map((gap) => (
                      <li key={`${gap.from}-${gap.to}`}>
                        {formatDateTime(gap.from)} → {formatDateTime(gap.to)} ·{' '}
                        {GAP_REASON_LABELS[gap.reason]}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {unsynced > 0 ? (
                <p className="history-limit">{unsynced} lần đo không rõ giờ nên không có trên biểu đồ.</p>
              ) : null}
          {/* Chỉ render một biến thể theo breakpoint: không giữ hai cây DOM cùng chạy. */}
          {isCompactViewport ? (
            <ul className="history-cards" aria-label="Dữ liệu đo trong khoảng đã chọn">
              {visibleItems.map((item, index) => (
                <MeasurementCardItem
                  key={`card-${item.measuredAt ?? item.receivedAt}-${item.stepsSinceBoot}-${index}`}
                  item={item}
                />
              ))}
            </ul>
          ) : (
            <div
              className="history-table-wrap"
              role="region"
              aria-label="Bảng dữ liệu đo"
              tabIndex={0}
            >
              <table className="history-table">
                <caption>
                  Mới nhất trước. Đang hiện {visibleItems.length}/{observedCount} lần đo.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Lúc đo</th>
                    <th scope="col">Nhịp tim</th>
                    <th scope="col">Tình trạng</th>
                    <th scope="col">Pin</th>
                    <th scope="col">Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleItems.map((item, index) => (
                    <MeasurementTableRow
                      key={`${item.measuredAt ?? item.receivedAt}-${item.stepsSinceBoot}-${index}`}
                      item={item}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {canRevealMore || canFetchMore ? (
            <div className="history-load-more">
              <Button
                variant="secondary"
                onClick={loadMore}
                disabled={measurements.isFetchingNextPage}
              >
                {loadMoreLabel}
              </Button>
            </div>
          ) : null}

          {isCappedByWindow ? (
            <p className="history-limit">
              Bảng hiện tối đa {MAX_VISIBLE_ROWS} lần đo gần nhất. Bấm “Tải Excel” để lấy đủ{' '}
              {observedCount} lần đo.
            </p>
          ) : null}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
