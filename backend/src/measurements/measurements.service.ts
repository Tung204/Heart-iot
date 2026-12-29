import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, gt, inArray, isNotNull, isNull, lte, lt, max, min, or, sql } from 'drizzle-orm';
import {
  REPORTED_INCIDENT_STATES,
  idSchema,
  isoDateTimeSchema,
  isSyntheticDataSource,
} from '@heart-iot/contracts';
import type {
  Coverage,
  DailySummary,
  MeasurementGap,
  MeasurementPoint,
  MeasurementSeriesQuery,
  MeasurementSeriesResponse,
  MeasurementsResponse,
} from '@heart-iot/contracts/measurements';
import type { InsightsQuery, InsightsResponse } from '@heart-iot/contracts/insights';
import { DB, type AppDb } from '../database/database';
import {
  deviceAssignments,
  incidents,
  telemetry,
  type TelemetryRow,
} from '../database/schema';
import { AccessService } from '../access/access.service';
import { AuditService } from '../access/audit.service';
import { AppError } from '../common/app-error';
import { decodeCursor } from '../common/pagination';
import { measurementWorkbook } from './measurement-workbook';
import { PolicyService } from '../policy/policy.service';
import {
  buildDailyInsights,
  buildInsightDayWindows,
  buildInsightNotes,
  coverageCounts,
  localDateKey,
  summarizeInsights,
  type InsightIncidentRow,
  type InsightTelemetryRow,
} from './insights';
import { computeGaps, gapThresholdMs } from './gaps';
import { countSteps, stepNotes } from './steps';
import { zonedDayToUtcRange } from './time-utils';

/**
 * Truy vấn đo lường — semantics v1 (R-04, docs/04):
 * - Mỗi envelope là một snapshot tại `measured_at`; coverage đếm snapshot hợp lệ
 *   theo `expectedIntervalSeconds` (heartbeatIntervalSeconds của policy), không
 *   gộp/trung bình mẫu ở endpoint measurements.
 * - Bản ghi `measured_at: null` / `clock_status: unsynced` không vào timeline,
 *   đếm `excludedUnsyncedCount`; nếu cả khoảng không có mốc tin cậy thì gap có
 *   lý do `clock_unsynced`. Không bịa mẫu.
 * - Bản ghi `is_quarantined = true` (giờ đo lệch quá dung sai hoặc ngoài
 *   assignment) bị loại khỏi **mọi** đường đọc telemetry; mẫu có
 *   `measured_at > now` cũng không được tính cho tới khi thời gian thật đi qua.
 * - Cursor ổn định theo (measuredAt, id).
 */

const MAX_WINDOW_MS = 31 * 24 * 3600 * 1000;
const DEFAULT_WINDOW_MS = 24 * 3600 * 1000;

type SubjectAssignments = { ids: string[]; startedAt: Map<string, Date> };

export const CSV_HEADER = [
  'measured_at',
  'received_at',
  'heart_rate_bpm',
  'heart_rate_quality',
  'motion_quality',
  'steps_since_boot',
  'battery_percent',
  'clock_status',
  'is_late',
  'is_quarantined',
  'source',
  'is_synthetic',
];

@Injectable()
export class MeasurementsService {
  constructor(
    @Inject(DB) private readonly db: AppDb,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly policy: PolicyService,
  ) {}

  // ---------------------------------------------------------------------------
  // GET /subjects/:id/measurements
  // ---------------------------------------------------------------------------

  async list(
    userId: string,
    subjectId: string,
    query: { from?: string; to?: string; limit: number; cursor?: string; order?: 'asc' | 'desc' },
  ): Promise<MeasurementsResponse> {
    const requestedFrom = query.from ? new Date(query.from) : null;
    // Thiếu quyền xem số đo → 403 nghiệp vụ; cửa sổ mặc định kẹp theo mốc chia sẻ
    // (không 403 khi caregiver vừa được accept) còn `from` chỉ định sớm hơn quyền vẫn bị từ chối.
    const { effectiveFrom } = await this.access.requireMeasurementsHistory(
      userId,
      subjectId,
      requestedFrom ?? undefined,
    );
    const { from, to } = resolveWindow(query.from, query.to);
    const windowFrom = from < effectiveFrom ? effectiveFrom : from;
    // Trần cửa sổ telemetry là hiện tại: mẫu `measured_at` tương lai không được
    // đếm vào coverage/gap dù client xin `to` xa hơn.
    const coverageTo = new Date(
      Math.max(windowFrom.getTime(), Math.min(to.getTime(), Date.now())),
    );
    const policy = await this.policy.getActive();
    const intervalSeconds = policy.value.heartbeatIntervalSeconds;
    const { ids: assignmentIds } = await this.assignmentsForSubject(subjectId);
    const syncedBase = timelineFilter(assignmentIds, windowFrom, coverageTo);

    const newestFirst = query.order === 'desc';
    const after = newestFirst ? lt : gt;
    const direction = newestFirst ? desc : asc;
    let pageWhere: ReturnType<typeof and> | undefined = syncedBase;
    if (query.cursor) {
      const cursor = decodeMeasurementCursor(query.cursor);
      pageWhere = and(
        syncedBase,
        or(
          after(telemetry.measuredAt, cursor.measuredAt),
          and(eq(telemetry.measuredAt, cursor.measuredAt), after(telemetry.id, cursor.id)),
        ),
      );
    }

    const [pageRows, coverage] = await Promise.all([
      this.db
        .select()
        .from(telemetry)
        .where(pageWhere)
        .orderBy(direction(telemetry.measuredAt), direction(telemetry.id))
        .limit(query.limit + 1),
      this.windowCoverage(assignmentIds, windowFrom, coverageTo, intervalSeconds),
    ]);

    const hasMore = pageRows.length > query.limit;
    const items = pageRows.slice(0, query.limit);
    const lastItem = items[items.length - 1];

    return {
      items: items.map(toMeasurementPoint),
      nextCursor: hasMore && lastItem?.measuredAt
        ? encodeMeasurementCursor(lastItem.measuredAt, lastItem.id)
        : null,
      ...coverage,
      nextCursorMeta:
        hasMore && lastItem?.measuredAt
          ? { measuredAt: lastItem.measuredAt.toISOString(), id: lastItem.id }
          : undefined,
    };
  }

  // ---------------------------------------------------------------------------
  // GET /subjects/:id/measurements/series
  // ---------------------------------------------------------------------------

  /** Gộp ngay trong DB để biểu đồ một ngày hay 30 ngày đều chỉ tải vài trăm điểm. */
  async series(
    userId: string,
    subjectId: string,
    query: MeasurementSeriesQuery,
  ): Promise<MeasurementSeriesResponse> {
    const { effectiveFrom } = await this.access.requireMeasurementsHistory(
      userId,
      subjectId,
      query.from ? new Date(query.from) : undefined,
    );
    const { from, to } = resolveWindow(query.from, query.to);
    const windowFrom = from < effectiveFrom ? effectiveFrom : from;
    const windowTo = new Date(Math.max(windowFrom.getTime(), Math.min(to.getTime(), Date.now())));
    const policy = await this.policy.getActive();
    const intervalSeconds = policy.value.heartbeatIntervalSeconds;
    // Ô tính trên khoảng người dùng xin, không co theo "bây giờ": trục đứng yên khi tải lại.
    const bucketSeconds = Math.max(
      intervalSeconds,
      Math.ceil((to.getTime() - windowFrom.getTime()) / 1000 / query.points),
    );
    const { ids: assignmentIds } = await this.assignmentsForSubject(subjectId);
    const bucket = sql<number>`floor(extract(epoch from (${telemetry.measuredAt} - ${windowFrom.toISOString()}::timestamptz)) / ${bucketSeconds}::int)::int`;
    const bpm = sql`(${telemetry.metrics}->>'heart_rate_bpm')::float`;

    const [rows, coverage, simulated] = await Promise.all([
      this.db
        .select({
          bucket,
          avg: sql<number>`avg(${bpm})::float`,
          min: sql<number>`min(${bpm})::float`,
          max: sql<number>`max(${bpm})::float`,
          samples: sql<number>`count(*)::int`,
        })
        .from(telemetry)
        .where(
          and(
            timelineFilter(assignmentIds, windowFrom, windowTo),
            sql`${telemetry.quality}->>'heart_rate' = 'valid'`,
            sql`${telemetry.metrics}->>'heart_rate_bpm' is not null`,
          ),
        )
        .groupBy(sql`1`)
        .orderBy(sql`1`),
      this.windowCoverage(assignmentIds, windowFrom, windowTo, intervalSeconds),
      this.db
        .select({ id: telemetry.id })
        .from(telemetry)
        .where(
          and(
            timelineFilter(assignmentIds, windowFrom, windowTo),
            inArray(telemetry.source, ['simulator', 'synthetic']),
          ),
        )
        .limit(1),
    ]);

    const at = (index: number) =>
      new Date(Math.min(windowFrom.getTime() + index * bucketSeconds * 1000, to.getTime()));
    return {
      bucketSeconds,
      points: rows.map((row) => ({
        from: at(row.bucket).toISOString(),
        to: at(row.bucket + 1).toISOString(),
        avgBpm: Math.round(row.avg * 10) / 10,
        minBpm: row.min,
        maxBpm: row.max,
        validSamples: row.samples,
      })),
      ...coverage,
      source: simulated.length > 0 ? 'synthetic' : 'device',
    };
  }

  // ---------------------------------------------------------------------------
  // GET /subjects/:id/daily-summary
  // ---------------------------------------------------------------------------

  async dailySummary(
    userId: string,
    subjectId: string,
    date: string,
    /** Cho scheduler/test: mốc "hiện tại" cố định thay vì đồng hồ hệ thống. */
    now: Date = new Date(),
  ): Promise<DailySummary> {
    const { access, effectiveFrom } = await this.access.requireMeasurementsHistory(
      userId,
      subjectId,
      undefined,
      now,
    );
    const canReceiveAlerts = this.access.canReceiveAlerts(access);
    const { from, to } = zonedDayToUtcRange(date, access.subject.timezone);
    if (from.getTime() > now.getTime()) {
      throw AppError.validation('Ngày yêu cầu nằm trong tương lai.');
    }
    if (to.getTime() <= effectiveFrom.getTime()) {
      throw AppError.forbidden('Ngày yêu cầu nằm trước mốc chia sẻ dữ liệu.', {
        effectiveFrom: effectiveFrom.toISOString(),
      });
    }
    // Ngày có mốc chia sẻ ở giữa (thường là hôm nay): chỉ tính phần sau khi được chia sẻ.
    const windowFrom = from < effectiveFrom ? effectiveFrom : from;
    // Ngày đang diễn ra: mọi phép tính telemetry chỉ tới hiện tại, không tới cuối
    // ngày; mẫu tương lai không được kéo coverage/lastSeenAt về tương lai.
    const coverageTo = to.getTime() > now.getTime() ? now : to;

    const policy = await this.policy.getActive();
    const intervalSeconds = policy.value.heartbeatIntervalSeconds;
    const assignments = await this.assignmentsForSubject(subjectId);
    const assignmentIds = assignments.ids;

    const dayRows = await this.db
      .select()
      .from(telemetry)
      .where(
        and(
          inArray(telemetry.assignmentId, assignmentIds),
          eq(telemetry.isQuarantined, false),
          isNotNull(telemetry.measuredAt),
          gte(telemetry.measuredAt, windowFrom),
          lt(telemetry.measuredAt, coverageTo),
        ),
      )
      .orderBy(asc(telemetry.measuredAt), asc(telemetry.id));

    const [unsyncedCount, incidentRows] = await Promise.all([
      this.countUnsyncedInWindow(assignmentIds, windowFrom, coverageTo),
      canReceiveAlerts
        ? this.db
            .select({ state: incidents.state })
            .from(incidents)
            .where(
              and(
                eq(incidents.subjectId, subjectId),
                // Cùng cửa sổ với số đo: người thân không đếm được cảnh báo trước mốc chia sẻ.
                gte(incidents.detectedAt, windowFrom),
                lt(incidents.detectedAt, to),
                inArray(incidents.state, [...REPORTED_INCIDENT_STATES]),
              ),
            )
        : Promise.resolve(null),
    ]);

    const measuredAts = dayRows
      .map((row) => row.measuredAt)
      .filter((value): value is Date => value !== null);
    const lastMeasured = measuredAts.length > 0 ? measuredAts[measuredAts.length - 1] : null;
    const synthetic = dayRows.some((row) => isSyntheticDataSource(row.source));
    const steps = countSteps([{ key: date, from: windowFrom, to: coverageTo }], dayRows, {
      intervalSeconds,
      assignmentStartedAt: assignments.startedAt,
    })[0]!;

    return {
      date,
      timezone: access.subject.timezone,
      heartRate: computeHeartRate(dayRows),
      steps: { total: steps.total, completeness: steps.completeness, notes: stepNotes(steps) },
      coverage: computeCoverage(windowFrom, coverageTo, intervalSeconds, measuredAts.length),
      gaps: computeGaps(windowFrom, coverageTo, intervalSeconds, measuredAts, unsyncedCount),
      incidents: incidentRows && {
        total: incidentRows.length,
        resolved: incidentRows.filter((row) => row.state === 'resolved').length,
      },
      lastSeenAt: lastMeasured ? lastMeasured.toISOString() : null,
      batteryPercent: dayRows.length > 0 ? (dayRows[dayRows.length - 1]?.batteryPercent ?? null) : null,
      source: synthetic ? 'synthetic' : 'device',
    };
  }

  // ---------------------------------------------------------------------------
  // GET /subjects/:id/insights
  // ---------------------------------------------------------------------------

  /**
   * Xu hướng 7..30 ngày (FR-05). Một query telemetry + một query incidents cho cả
   * cửa sổ; không gọi dailySummary nhiều lần.
   *
   * Quyền: `requireMeasurementsHistory` chặn hẳn caregiver không được xem số đo (403),
   * và không truyền `from` nên cửa sổ sớm hơn mốc chia sẻ bị **cắt** thay vì 403;
   * ngày hoàn toàn trước mốc chia sẻ vẫn trả về dạng rỗng.
   * Ngày đang diễn ra chỉ tính tới hiện tại.
   */
  async insights(
    userId: string,
    subjectId: string,
    query: InsightsQuery,
    /** Cho scheduler/test: mốc "hiện tại" cố định thay vì đồng hồ hệ thống. */
    now: Date = new Date(),
  ): Promise<InsightsResponse> {
    const { access, effectiveFrom } = await this.access.requireMeasurementsHistory(
      userId,
      subjectId,
      null,
      now,
    );
    const timezone = access.subject.timezone;
    const windows = buildInsightDayWindows(query.days, now, timezone);
    const firstWindow = windows[0];
    if (!firstWindow) throw AppError.validation('Khoảng ngày không hợp lệ.');

    // Cắt cả truy vấn theo mốc chia sẻ: dữ liệu trước đó không rời khỏi DB.
    const queryFrom = new Date(Math.max(firstWindow.from.getTime(), effectiveFrom.getTime()));
    const assignments = await this.assignmentsForSubject(subjectId);
    const assignmentIds = assignments.ids;
    const policy = await this.policy.getActive();
    const intervalSeconds = policy.value.heartbeatIntervalSeconds;
    const hasWindow = queryFrom.getTime() <= now.getTime();

    const [telemetryRows, incidentRows] = await Promise.all([
      assignmentIds.length === 0 || !hasWindow
        ? Promise.resolve([] as InsightTelemetryRow[])
        : this.db
            .select({
              measuredAt: telemetry.measuredAt,
              assignmentId: telemetry.assignmentId,
              bootId: telemetry.bootId,
              uptimeMs: telemetry.uptimeMs,
              metrics: telemetry.metrics,
              quality: telemetry.quality,
              source: telemetry.source,
            })
            .from(telemetry)
            .where(
              and(
                inArray(telemetry.assignmentId, assignmentIds),
                eq(telemetry.isQuarantined, false),
                isNotNull(telemetry.measuredAt),
                gte(telemetry.measuredAt, queryFrom),
                lte(telemetry.measuredAt, now),
              ),
            )
            .orderBy(asc(telemetry.measuredAt), asc(telemetry.id)),
      !this.access.canReceiveAlerts(access)
        ? Promise.resolve(null)
        : !hasWindow
        ? Promise.resolve([] as InsightIncidentRow[])
        : this.db
            .select({ detectedAt: incidents.detectedAt, state: incidents.state })
            .from(incidents)
            .where(
              and(
                eq(incidents.subjectId, subjectId),
                gte(incidents.detectedAt, queryFrom),
                lte(incidents.detectedAt, now),
                inArray(incidents.state, [...REPORTED_INCIDENT_STATES]),
              ),
            )
            .orderBy(asc(incidents.detectedAt)),
    ]);

    const days = buildDailyInsights({
      windows,
      telemetryRows,
      incidentRows,
      effectiveFrom,
      now,
      intervalSeconds,
      assignmentStartedAt: assignments.startedAt,
    });
    const summary = summarizeInsights(days);

    return {
      subjectId,
      timezone,
      from: firstWindow.from.toISOString(),
      to: now.toISOString(),
      days,
      summary,
      notes: buildInsightNotes(days, summary),
    };
  }

  // ---------------------------------------------------------------------------
  // GET /subjects/:id/export.xlsx, /subjects/:id/export.csv
  // ---------------------------------------------------------------------------

  /** Cùng kiểm quyền, bộ lọc và nhật ký cho mọi định dạng tải về. */
  private async exportRows(
    userId: string,
    subjectId: string,
    query: { from?: string; to?: string },
    format: 'csv' | 'xlsx',
  ) {
    const { from, to } = resolveWindow(query.from, query.to);
    const { access } = await this.access.requireMeasurementsHistory(userId, subjectId, from);
    const { ids: assignmentIds } = await this.assignmentsForSubject(subjectId);
    // CSV cũng là đường đọc: không xuất mẫu cách ly hoặc mẫu tương lai.
    const windowTo = to.getTime() > Date.now() ? new Date() : to;

    const rows = await this.db
      .select()
      .from(telemetry)
      .where(
        and(
          inArray(telemetry.assignmentId, assignmentIds),
          eq(telemetry.isQuarantined, false),
          or(
            and(
              isNotNull(telemetry.measuredAt),
              gte(telemetry.measuredAt, from),
              lte(telemetry.measuredAt, windowTo),
            ),
            and(
              isNull(telemetry.measuredAt),
              gte(telemetry.receivedAt, from),
              lte(telemetry.receivedAt, windowTo),
            ),
          ),
        ),
      )
      .orderBy(
        sql`${telemetry.measuredAt} asc nulls last, ${telemetry.receivedAt} asc, ${telemetry.id} asc`,
      );

    await this.audit.record({
      actorUserId: userId,
      actorKind: 'user',
      action: 'measurement.export',
      targetType: 'subject',
      targetId: subjectId,
      outcome: 'success',
      metadata: { from: from.toISOString(), to: to.toISOString(), rowCount: rows.length, format },
    });
    return { from, to, rows, subject: access.subject };
  }

  async exportXlsx(
    userId: string,
    subjectId: string,
    query: { from?: string; to?: string },
  ): Promise<{ file: Buffer; filename: string }> {
    const { from, to, rows, subject } = await this.exportRows(userId, subjectId, query, 'xlsx');
    const { displayName, timezone } = subject;
    const file = await measurementWorkbook({ displayName, timezone, from, to, rows });
    const day = (date: Date) => localDateKey(date, timezone).split('-').reverse().join('-');
    const name = displayName.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim();
    return { file, filename: `Số đo ${name} ${day(from)} đến ${day(to)}.xlsx` };
  }

  async exportCsv(
    userId: string,
    subjectId: string,
    query: { from?: string; to?: string },
  ): Promise<{ csv: string; filename: string }> {
    const { from, to, rows } = await this.exportRows(userId, subjectId, query, 'csv');
    const lines = [CSV_HEADER.join(',')];
    for (const row of rows) {
      lines.push(
        toCsvRow([
          row.measuredAt ? row.measuredAt.toISOString() : null,
          row.receivedAt.toISOString(),
          row.metrics.heart_rate_bpm,
          row.quality.heart_rate,
          row.quality.motion,
          row.metrics.steps_since_boot,
          row.batteryPercent,
          row.clockStatus,
          row.isLate,
          row.isQuarantined,
          row.source,
          isSyntheticDataSource(row.source),
        ]),
      );
    }

    const datePart = (d: Date): string => d.toISOString().slice(0, 10);
    return {
      csv: lines.join('\r\n'),
      filename: `subject-${subjectId}-${datePart(from)}-${datePart(to)}.csv`,
    };
  }

  // ---------------------------------------------------------------------------
  // Nội bộ
  // ---------------------------------------------------------------------------

  private async assignmentsForSubject(subjectId: string): Promise<SubjectAssignments> {
    const rows = await this.db
      .select({ id: deviceAssignments.id, startedAt: deviceAssignments.startedAt })
      .from(deviceAssignments)
      .where(eq(deviceAssignments.subjectId, subjectId));
    return {
      ids: rows.map((row) => row.id),
      startedAt: new Map(rows.map((row) => [row.id, row.startedAt])),
    };
  }

  /** Độ phủ + khoảng thiếu tính trong DB, không kéo mọi mốc thời gian về Node. */
  private async windowCoverage(
    assignmentIds: string[],
    from: Date,
    to: Date,
    intervalSeconds: number,
  ): Promise<{ coverage: Coverage; gaps: MeasurementGap[]; excludedUnsyncedCount: number }> {
    const thresholdSeconds = gapThresholdMs(intervalSeconds) / 1000;
    const ordered = this.db
      .select({
        measuredAt: telemetry.measuredAt,
        previousAt: sql<Date | null>`lag(${telemetry.measuredAt}) over (order by ${telemetry.measuredAt})`
          .mapWith(telemetry.measuredAt)
          .as('previous_at'),
      })
      .from(telemetry)
      .where(timelineFilter(assignmentIds, from, to))
      .as('ordered');

    const [bounds, breaks, excludedUnsyncedCount] = await Promise.all([
      this.db
        .select({ observed: count(), first: min(telemetry.measuredAt), last: max(telemetry.measuredAt) })
        .from(telemetry)
        .where(timelineFilter(assignmentIds, from, to)),
      this.db
        .select({ from: ordered.previousAt, to: ordered.measuredAt })
        .from(ordered)
        .where(
          sql`${ordered.measuredAt} - ${ordered.previousAt} > ${thresholdSeconds}::int * interval '1 second'`,
        )
        .orderBy(asc(ordered.measuredAt)),
      this.countUnsyncedInWindow(assignmentIds, from, to),
    ]);

    const observed = bounds[0]?.observed ?? 0;
    const first = bounds[0]?.first;
    const last = bounds[0]?.last;
    const gaps =
      first && last
        ? [
            ...computeGaps(from, first, intervalSeconds, [first], 0),
            ...breaks.flatMap((row) =>
              row.from && row.to
                ? [{ from: row.from.toISOString(), to: row.to.toISOString(), reason: 'no_data' as const }]
                : [],
            ),
            ...computeGaps(last, to, intervalSeconds, [last], 0),
          ]
        : computeGaps(from, to, intervalSeconds, [], excludedUnsyncedCount);
    return {
      coverage: computeCoverage(from, to, intervalSeconds, observed),
      gaps,
      excludedUnsyncedCount,
    };
  }

  private async countUnsyncedInWindow(
    assignmentIds: string[],
    from: Date,
    to: Date,
  ): Promise<number> {
    if (assignmentIds.length === 0) return 0;
    const rows = await this.db
      .select({ id: telemetry.id })
      .from(telemetry)
      .where(
        and(
          inArray(telemetry.assignmentId, assignmentIds),
          eq(telemetry.isQuarantined, false),
          or(isNull(telemetry.measuredAt), eq(telemetry.clockStatus, 'unsynced')),
          gte(telemetry.receivedAt, from),
          lte(telemetry.receivedAt, to),
        ),
      );
    return rows.length;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Mẫu lên được trục thời gian: đúng hồ sơ, có giờ đo, không cách ly, trong khoảng. */
function timelineFilter(assignmentIds: string[], from: Date, to: Date) {
  return and(
    inArray(telemetry.assignmentId, assignmentIds),
    eq(telemetry.isQuarantined, false),
    isNotNull(telemetry.measuredAt),
    gte(telemetry.measuredAt, from),
    lte(telemetry.measuredAt, to),
  );
}

function resolveWindow(fromRaw?: string, toRaw?: string): { from: Date; to: Date } {
  const now = new Date();
  const from = fromRaw ? new Date(fromRaw) : new Date(now.getTime() - DEFAULT_WINDOW_MS);
  const to = toRaw ? new Date(toRaw) : now;
  if (from.getTime() >= to.getTime()) {
    throw AppError.validation('from phải sớm hơn to.');
  }
  if (to.getTime() - from.getTime() > MAX_WINDOW_MS) {
    throw AppError.validation('Khoảng thời gian tối đa là 31 ngày.');
  }
  return { from, to };
}

function encodeMeasurementCursor(measuredAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ m: measuredAt.toISOString(), i: id }), 'utf8').toString(
    'base64url',
  );
}

function decodeMeasurementCursor(cursor: string): { measuredAt: Date; id: string } {
  const value = decodeCursor(cursor);
  const measuredAtRaw = value.m;
  const idRaw = value.i;
  if (typeof measuredAtRaw !== 'string' || typeof idRaw !== 'string') {
    throw AppError.validation('Cursor phân trang không hợp lệ.');
  }
  const measuredAt = isoDateTimeSchema.safeParse(measuredAtRaw);
  if (!measuredAt.success || !idSchema.safeParse(idRaw).success) {
    throw AppError.validation('Cursor phân trang không hợp lệ.');
  }
  return { measuredAt: new Date(measuredAt.data), id: idRaw };
}

function toMeasurementPoint(row: TelemetryRow): MeasurementPoint {
  return {
    measuredAt: row.measuredAt ? row.measuredAt.toISOString() : null,
    receivedAt: row.receivedAt.toISOString(),
    heartRateBpm: row.metrics.heart_rate_bpm,
    heartRateQuality: row.quality.heart_rate,
    motionQuality: row.quality.motion,
    stepsSinceBoot: row.metrics.steps_since_boot,
    batteryPercent: row.batteryPercent,
    isLate: row.isLate,
    isQuarantined: row.isQuarantined,
  };
}

function computeCoverage(
  from: Date,
  to: Date,
  intervalSeconds: number,
  observedCount: number,
): Coverage {
  // Một công thức duy nhất với insights (coverageCounts), tránh lệch cách tính.
  const { percent, expectedCount } = coverageCounts(from, to, intervalSeconds, observedCount);
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    expectedIntervalSeconds: intervalSeconds,
    observedCount,
    expectedCount,
    percent,
  };
}

function computeHeartRate(rows: TelemetryRow[]): DailySummary['heartRate'] {
  const values: number[] = [];
  for (const row of rows) {
    if (row.quality.heart_rate === 'valid' && row.metrics.heart_rate_bpm !== null) {
      values.push(row.metrics.heart_rate_bpm);
    }
  }
  if (values.length === 0) return null;
  const sum = values.reduce((acc, value) => acc + value, 0);
  return {
    avg: Math.round((sum / values.length) * 10) / 10,
    min: values.reduce((low, value) => Math.min(low, value), Infinity),
    max: values.reduce((high, value) => Math.max(high, value), -Infinity),
    validSamples: values.length,
    invalidSamples: rows.length - values.length,
  };
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function toCsvRow(values: Array<string | number | boolean | null>): string {
  return values.map((value) => csvCell(value === null || value === undefined ? '' : String(value))).join(',');
}
