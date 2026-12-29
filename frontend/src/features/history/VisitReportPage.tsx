import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { formatHoursAsDays, VISIT_REPORT_DEFAULT_DAYS } from '@heart-iot/contracts/reports';
import { BackLink } from '../../components/BackLink';
import { Button, ButtonLink } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageHeader } from '../../components/PageHeader';
import { PageLoader } from '../../components/PageLoader';
import { formatDateTime, formatDayKey, timeZoneLabel, todayInTimeZone } from '../../lib/format';
import { getApiErrorMessage, isApiError } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { useActiveSubject } from '../subjects/selection';
import { useSubjects } from '../subjects/useSubjects';
import { RequestAccessLink } from '../share/RequestAccessLink';
import { fetchVisitReport } from './report-api';
import './report.css';

function isForbiddenError(error: unknown): boolean {
  return isApiError(error) && (error.status === 403 || error.code === 'FORBIDDEN');
}

function isValidationError(error: unknown): boolean {
  return isApiError(error) && (error.status === 422 || error.code === 'VALIDATION_FAILED');
}

/** Số nguyên có dấu phân cách nhóm theo vi-VN — chỉ để đọc, không đổi giá trị. */
const NUMBER_FORMAT = new Intl.NumberFormat('vi-VN');
const DECIMAL_FORMAT = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const ISO_DAY_IN_TEXT = /\b(\d{4}-\d{2}-\d{2})\b/g;

/**
 * Điểm chú ý do API trả về có thể trộn ngày `YYYY-MM-DD` trong câu (ví dụ
 * khoảng thiếu dữ liệu) với ngày đã định dạng ở tiêu đề. Đưa mọi ngày trong
 * câu về cùng `DD/MM/YYYY` để phiếu không trộn hai định dạng.
 */
function formatDaysInText(text: string): string {
  return text.replace(ISO_DAY_IN_TEXT, (day) => formatDayKey(day));
}

const shiftDay = (day: string, days: number): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/**
 * `/app/history/report` — phiếu theo dõi sức khỏe 1 trang A4 (FR-16 + FR-22).
 *
 * - Vào từ Lịch sử đo, giữ `from`/`to` đang xem (ngày địa phương YYYY-MM-DD).
 * - Chỉ gọi API khi có hồ sơ và `canViewMeasurements`; 403/422 hiện câu nghiệp
 *   vụ + đường về, không mời thử lại vô ích.
 * - In bằng `window.print()` và print CSS; không thêm thư viện PDF.
 * - Chỉ nêu số liệu + ngày, không kết luận y khoa; nhãn mô phỏng và disclaimer
 *   lấy nguyên văn từ API/hợp đồng.
 */
export function VisitReportPage() {
  const subjects = useSubjects();
  const activeSubject = useActiveSubject(subjects.data);
  const [searchParams] = useSearchParams();
  const from = searchParams.get('from') ?? undefined;
  const to = searchParams.get('to') ?? undefined;

  const canView = activeSubject
    ? activeSubject.role === 'owner' || activeSubject.permissions.canViewMeasurements !== false
    : false;

  const report = useQuery({
    queryKey: activeSubject
      ? queryKeys.visitReport(activeSubject.id, { from, to })
      : (['subjects', 'none', 'visit-report', from ?? '', to ?? ''] as const),
    queryFn: ({ signal }) =>
      activeSubject
        ? fetchVisitReport(activeSubject.id, { from, to }, signal)
        : Promise.resolve(null),
    enabled: Boolean(activeSubject) && canView,
    staleTime: 30_000,
  });

  const backLink = (
    <BackLink to="/app/overview" label="Sức khỏe" />
  );

  if (subjects.isPending) {
    return (
      <div className="stack report-page">
        <PageHeader title="Phiếu đi khám" breadcrumb={backLink} />
        <PageLoader label="Đang tải…" />
      </div>
    );
  }

  if (subjects.isError) {
    return (
      <div className="stack report-page">
        <PageHeader title="Phiếu đi khám" breadcrumb={backLink} />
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
      <div className="stack report-page">
        <PageHeader title="Phiếu đi khám" breadcrumb={backLink} />
        <EmptyState
          art="user"
          title="Chưa có ai để tạo phiếu"
          description="Thêm người thân trước."
          action={<ButtonLink to="/app/subjects">Thêm người</ButtonLink>}
        />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="stack report-page">
        <PageHeader title="Phiếu đi khám" breadcrumb={backLink} />
        <EmptyState
          title="Bạn chưa được xem số đo"
          description="Cần được xem số đo mới tạo được phiếu."
          action={
            <>
              <RequestAccessLink />
              <ButtonLink to="/app/overview">Về Sức khỏe</ButtonLink>
            </>
          }
        />
      </div>
    );
  }

  if (report.isPending) {
    return (
      <div className="stack report-page">
        <PageHeader title="Phiếu đi khám" breadcrumb={backLink} />
        <PageLoader label="Đang tạo phiếu…" />
      </div>
    );
  }

  if (report.isError) {
    const forbidden = isForbiddenError(report.error);
    const validation = isValidationError(report.error);
    return (
      <div className="stack report-page">
        <PageHeader title="Phiếu đi khám" breadcrumb={backLink} />
        <EmptyState
          title={
            forbidden
              ? 'Bạn không có quyền xem phiếu này'
              : validation
                ? 'Không tạo được phiếu cho khoảng ngày này'
                : 'Không tạo được phiếu'
          }
          description={getApiErrorMessage(
            report.error,
            'Kiểm tra kết nối với máy chủ và thử lại.',
          )}
          action={<ButtonLink to="/app/overview">Về Sức khỏe</ButtonLink>}
        />
      </div>
    );
  }

  const data = report.data;
  if (!data) return null;

  const hr = data.summary.heartRate;
  const steps = data.summary.steps;
  const today = todayInTimeZone(data.subject.timezone);
  /** Chưa có gì để đưa bác sĩ: không in một tờ toàn ô trống. */
  const empty = data.summary.measurementCount === 0 && (data.incidents?.items.length ?? 0) === 0;
  const latestIncident = data.incidents?.items
    .map((item) => item.detectedAt)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];

  return (
    <div className="stack report-page">
      <PageHeader
        title="Phiếu đi khám"
        breadcrumb={backLink}
        tabs={
      <nav className="segments report-range" aria-label="Khoảng ngày của phiếu">
        {[7, 30].map((days) => {
          const range = { from: shiftDay(today, 1 - days), to: today };
          // So với khoảng đã xin, vì kỳ trong phiếu bị rút ngắn khi hồ sơ mới được chia sẻ.
          const active =
            (from ?? shiftDay(today, 1 - VISIT_REPORT_DEFAULT_DAYS)) === range.from && (to ?? today) === range.to;
          return (
            <Link
              key={days}
              to={`?${new URLSearchParams(range).toString()}`}
              replace
              className={`segments__item${active ? ' is-active' : ''}`}
              aria-current={active ? 'true' : undefined}
            >
              {days} ngày
            </Link>
          );
        })}
      </nav>
        }
        actions={
          <div className="report-actions">
            {empty ? null : <Button onClick={() => window.print()}>In / Lưu PDF</Button>}
          </div>
        }
      />

      <article className="report-sheet" aria-labelledby="report-sheet-heading">
        <header className="report-sheet__head">
          <div>
            <p className="report-sheet__label">Hồ sơ</p>
            <h2 id="report-sheet-heading" className="report-sheet__subject">
              {data.subject.displayName}
            </h2>
          </div>
          <dl className="report-sheet__facts">
            <div>
              <dt>Kỳ báo cáo</dt>
              <dd>
                {formatDayKey(data.period.from)} – {formatDayKey(data.period.to)} ·{' '}
                {data.period.days} ngày
              </dd>
            </div>
            <div>
              <dt>Ngày xuất</dt>
              <dd>{formatDateTime(data.generatedAt)}</dd>
            </div>
          </dl>
        </header>

        {data.simulated ? (
          <p className="report-simulated" role="note">
            Dữ liệu mô phỏng
          </p>
        ) : null}

        {empty ? (
          <EmptyState
            headingLevel={3}
            art="heart"
            title="Chưa có số đo"
            description="Phiếu cần ít nhất một ngày có số đo."
            action={<ButtonLink to="/app/devices">Kiểm tra vòng đeo</ButtonLink>}
          />
        ) : (
          <>
        <section className="report-section" aria-labelledby="report-summary-heading">
          <h2 id="report-summary-heading" className="report-section__title">
            Tổng hợp trong kỳ
          </h2>
          <dl className="report-metrics">
            <div className="report-metric">
              <dt>Số lần đo</dt>
              <dd>{NUMBER_FORMAT.format(data.summary.measurementCount)}</dd>
            </div>
            <div className="report-metric">
              <dt>Ngày có đo</dt>
              <dd>
                {data.summary.daysWithData}/{data.period.days}
              </dd>
              <p className="report-metric__note">
                {DECIMAL_FORMAT.format(data.summary.coveragePercent)}% số ngày trong kỳ
              </p>
            </div>
            <div className="report-metric">
              <dt>Nhịp tim trung bình</dt>
              <dd>{hr ? `${Math.round(hr.avg)} nhịp/phút` : '—'}</dd>
              <p className="report-metric__note">
                {hr
                  ? `Thấp nhất ${hr.min} · cao nhất ${hr.max} nhịp/phút`
                  : 'Không có lần đo nhịp tim nào dùng được'}
              </p>
            </div>
            <div className="report-metric">
              <dt>Tổng bước chân</dt>
              <dd>{steps ? NUMBER_FORMAT.format(steps.total) : '—'}</dd>
              <p className="report-metric__note">
                {steps
                  ? `Trung bình ${NUMBER_FORMAT.format(Math.round(steps.avgPerDay))} bước/ngày, tính trên ${steps.daysObserved} ngày có đo`
                  : 'Không có dữ liệu bước trong kỳ'}
              </p>
            </div>
          </dl>
        </section>

        <div className="report-columns">
          <section className="report-section" aria-labelledby="report-gaps-heading">
            <h2 id="report-gaps-heading" className="report-section__title">
              Lúc không có số đo
            </h2>
            {data.summary.gaps.length === 0 ? (
              <p className="report-note">Không có lần nào mất số đo từ 6 giờ trở lên.</p>
            ) : (
              <ul className="report-list">
                {data.summary.gaps.map((gap) => (
                  <li key={`${gap.from}-${gap.to}`}>
                    {formatDateTime(gap.from)} → {formatDateTime(gap.to)} ·{' '}
                    {formatHoursAsDays(gap.hours)}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="report-section" aria-labelledby="report-incidents-heading">
            <h2 id="report-incidents-heading" className="report-section__title">
              Cảnh báo ngã / SOS
            </h2>
            {data.incidents ? (
              <>
                <dl className="report-facts">
                  <div>
                    <dt>Nghi ngã</dt>
                    <dd>{data.incidents.falls}</dd>
                  </div>
                  <div>
                    <dt>SOS</dt>
                    <dd>{data.incidents.sos}</dd>
                  </div>
                  <div>
                    <dt>Đang mở</dt>
                    <dd>{data.incidents.open}</dd>
                  </div>
                </dl>
                <p className="report-note">
                  {latestIncident
                    ? `Mốc gần nhất: ${formatDateTime(latestIncident)}.`
                    : 'Không ghi nhận cảnh báo ngã/SOS trong kỳ.'}
                </p>
              </>
            ) : (
              <p className="report-note">
                Không có trong phiếu này vì người quản lý chưa chia sẻ cảnh báo với bạn. Để có đủ thông
                tin đi khám, hãy nhờ người quản lý in phiếu.
              </p>
            )}
          </section>
        </div>

        <section className="report-section" aria-labelledby="report-attention-heading">
          <h2 id="report-attention-heading" className="report-section__title">
            Điểm chú ý
          </h2>
          <p className="report-note report-note--emphasis">
            Chỉ nêu số liệu, không phải kết luận y khoa.
          </p>
          {data.attentionPoints.length === 0 ? (
            <p className="report-note">Không có điểm chú ý trong kỳ.</p>
          ) : (
            <ol className="report-attention">
              {data.attentionPoints.map((point, index) => (
                <li key={`${point.date}-${point.label}-${index}`}>
                  <p className="report-attention__title">
                    <strong>{point.label}</strong> · {formatDayKey(point.date)}
                  </p>
                  <p className="report-attention__detail">{formatDaysInText(point.detail)}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
          </>
        )}

        <footer className="report-sheet__foot">
          <p>{data.disclaimer}</p>
          <p className="report-sheet__stamp">
            Xuất lúc {formatDateTime(data.generatedAt)} · {timeZoneLabel(data.subject.timezone)}
          </p>
        </footer>
      </article>
    </div>
  );
}
