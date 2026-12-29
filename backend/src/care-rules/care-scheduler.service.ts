import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, like, lte, sql } from 'drizzle-orm';
import type { UserSummary } from '@heart-iot/contracts';
import {
  INCIDENT_ACTIVE_STATES,
  canViewMeasurements,
  normalizeCarePermissions,
} from '@heart-iot/contracts';
import {
  careDigestRuleConfigSchema,
  careDigestWeeklyRuleConfigSchema,
  type InactivityRuleConfig,
  inactivityRuleConfigSchema,
} from '@heart-iot/contracts/care-rules';
import { DB, type AppDb } from '../database/database';
import {
  auditLogs,
  careLinks,
  careReminders,
  deviceAssignments,
  devices,
  incidents,
  jobRuns,
  notificationOutbox,
  subjects,
  subjectRules,
  telemetry,
  users,
  type SubjectRow,
} from '../database/schema';
import { AccessService } from '../access/access.service';
import { AuditService } from '../access/audit.service';
import { ENV, type AppEnv } from '../config/env';
import { listPushRecipientIds } from '../notifications/push-recipients';
import { PolicyService } from '../policy/policy.service';
import { MeasurementsService } from '../measurements/measurements.service';
import { RemindersService } from '../reminders/reminders.service';
import { localDateKey } from '../measurements/insights';
import { addDays, formatDateVi } from '../common/local-date';
import {
  assessInactivity,
  inactivityWindowUtc,
  isDigestDue,
  isInactivityDue,
  isWeeklyDigestDue,
  localDateTimeToUtc,
  localTimeKey,
} from './care-rule-schedule';

const JOB_KEY = 'care_scheduler';
const TICK_MS = 60_000;

/**
 * Nhắc giờ (FR-15, phần trên web). Chính sách demo: báo cho chủ hồ sơ khi tới giờ;
 * quá 30 phút chưa ai đánh dấu thì báo người thân. Máy chủ khởi động lại trong vòng
 * 15 phút vẫn gửi bù, muộn hơn thì bỏ qua vì nhắc "tới giờ" lúc đó là sai.
 */
const REMINDER_MISSED_AFTER_MS = 30 * 60_000;
const REMINDER_CATCH_UP_MS = 15 * 60_000;

const WEEK_DAYS = 7;
const ALERTS_NOT_SHARED = 'Cảnh báo: người quản lý chưa chia sẻ phần này với bạn.';

type DigestKind = 'care_digest' | 'care_digest_weekly';

export type CareSchedulerResult = {
  runKey: string;
  skipped: boolean;
  subjects: number;
  digests: number;
  inactivity: number;
  reminders: number;
  skippedRules: number;
  failed: number;
};

type RuleWithSubject = {
  rule: typeof subjectRules.$inferSelect;
  subject: SubjectRow;
};

/**
 * Scheduler V9.2 — một tick 60 giây, giả định **một tiến trình** cho demo.
 * Nếu chạy nhiều instance phải bổ sung advisory lock; hiện `job_runs.run_key`
 * chỉ chống chạy lại cùng phút trong cùng DB.
 *
 * Không tạo incident, không phát cảnh báo khẩn: chỉ ghi outbox `care_rule`/
 * `care_digest`; worker thông báo hiện có kiểm lại quyền trước khi gửi.
 */
@Injectable()
export class CareSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CareSchedulerService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(DB) private readonly db: AppDb,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly policy: PolicyService,
    private readonly measurements: MeasurementsService,
    private readonly reminders: RemindersService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => {
      void this.runOnce().catch((error: unknown) => {
        this.logger.error(
          'Lỗi scheduler chăm sóc',
          error instanceof Error ? error.stack : String(error),
        );
      });
    }, TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Quan sát/test: job nền có bật không (luôn false khi NODE_ENV=test). */
  isScheduled(): boolean {
    return this.timer !== null;
  }

  /**
   * Chạy một tick với mốc thời gian tường minh. Gọi lại cùng phút trả
   * `skipped: true` và không xử lý gì; gọi ở phút kế tiếp vẫn không nhân đôi
   * thông báo nhờ dedupe_key theo ngày/người nhận.
   */
  async runOnce(now: Date = new Date()): Promise<CareSchedulerResult> {
    const runKey = `${JOB_KEY}:${now.toISOString().slice(0, 16)}`;
    const inserted = await this.db
      .insert(jobRuns)
      .values({ jobKey: JOB_KEY, runKey, startedAt: now, outcome: 'running', counters: {} })
      .onConflictDoNothing()
      .returning({ id: jobRuns.id });
    if (inserted.length === 0) {
      return {
        runKey,
        skipped: true,
        subjects: 0,
        digests: 0,
        inactivity: 0,
        reminders: 0,
        skippedRules: 0,
        failed: 0,
      };
    }

    const result: CareSchedulerResult = {
      runKey,
      skipped: false,
      subjects: 0,
      digests: 0,
      inactivity: 0,
      reminders: 0,
      skippedRules: 0,
      failed: 0,
    };

    try {
      const rules = await this.activeRules();
      const bySubject = new Map<string, RuleWithSubject[]>();
      for (const row of rules) {
        const list = bySubject.get(row.subject.id) ?? [];
        list.push(row);
        bySubject.set(row.subject.id, list);
      }

      for (const [subjectId, subjectRulesForSubject] of bySubject) {
        const subject = subjectRulesForSubject[0]?.subject;
        if (!subject) continue;
        result.subjects += 1;
        try {
          await this.processSubject(subject, subjectRulesForSubject, now, result);
        } catch (error) {
          result.failed += 1;
          this.logger.warn(
            `Không xử lý được quy tắc của hồ sơ ${subjectId}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      }

      for (const subject of await this.subjectsWithReminders()) {
        try {
          result.reminders += await this.processReminders(subject, now);
        } catch (error) {
          result.failed += 1;
          this.logger.warn(
            `Không gửi được nhắc giờ của hồ sơ ${subject.id}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      }

      await this.db
        .update(jobRuns)
        .set({
          finishedAt: new Date(),
          outcome: result.failed > 0 ? 'failed' : 'succeeded',
          counters: {
            subjects: result.subjects,
            digests: result.digests,
            inactivity: result.inactivity,
            reminders: result.reminders,
            skippedRules: result.skippedRules,
            failed: result.failed,
          },
        })
        .where(and(eq(jobRuns.jobKey, JOB_KEY), eq(jobRuns.runKey, runKey)));
      return result;
    } catch (error) {
      await this.db
        .update(jobRuns)
        .set({
          finishedAt: new Date(),
          outcome: 'failed',
          counters: { subjects: result.subjects, failed: result.failed + 1 },
        })
        .where(and(eq(jobRuns.jobKey, JOB_KEY), eq(jobRuns.runKey, runKey)));
      throw error;
    }
  }

  private async activeRules(): Promise<RuleWithSubject[]> {
    return this.db
      .select({ rule: subjectRules, subject: subjects })
      .from(subjectRules)
      .innerJoin(subjects, eq(subjects.id, subjectRules.subjectId))
      .where(and(eq(subjectRules.active, true), isNull(subjects.archivedAt)))
      .orderBy(asc(subjects.id), asc(subjectRules.kind));
  }

  private async processSubject(
    subject: SubjectRow,
    rules: RuleWithSubject[],
    now: Date,
    result: CareSchedulerResult,
  ): Promise<void> {
    const timezone = subject.timezone;
    const date = localDateKey(now, timezone);
    const owner = await this.activeOwner(subject.ownerUserId);
    if (!owner) {
      await this.auditSkip(subject.id, 'care_rule', date, 'no_recipient');
      result.skippedRules += 1;
      return;
    }

    for (const { rule } of rules) {
      if (rule.kind === 'inactivity') {
        const parsed = inactivityRuleConfigSchema.safeParse(rule.config);
        if (!parsed.success || !isInactivityDue(parsed.data, now, timezone)) continue;
        const created = await this.processInactivity(subject, owner, parsed.data, date, now);
        if (created > 0) result.inactivity += 1;
        else result.skippedRules += 1;
      } else if (rule.kind === 'care_digest') {
        const parsed = careDigestRuleConfigSchema.safeParse(rule.config);
        if (!parsed.success || !isDigestDue(parsed.data, now, timezone)) continue;
        const created = await this.processDigest(subject, owner, rule.kind, date, now);
        if (created > 0) result.digests += 1;
        else result.skippedRules += 1;
      } else if (rule.kind === 'care_digest_weekly') {
        const parsed = careDigestWeeklyRuleConfigSchema.safeParse(rule.config);
        if (!parsed.success || !isWeeklyDigestDue(parsed.data, now, timezone)) continue;
        const created = await this.processDigest(subject, owner, rule.kind, date, now);
        if (created > 0) result.digests += 1;
        else result.skippedRules += 1;
      }
    }
  }

  private async subjectsWithReminders(): Promise<SubjectRow[]> {
    const rows = await this.db
      .selectDistinctOn([subjects.id], { subject: subjects })
      .from(careReminders)
      .innerJoin(subjects, eq(subjects.id, careReminders.subjectId))
      .where(
        and(
          eq(careReminders.active, true),
          isNull(careReminders.archivedAt),
          isNull(subjects.archivedAt),
        ),
      )
      .orderBy(asc(subjects.id));
    return rows.map((row) => row.subject);
  }

  /** Tới giờ → chủ hồ sơ; quá 30 phút chưa đánh dấu → người thân xem được lịch nhắc. */
  private async processReminders(subject: SubjectRow, now: Date): Promise<number> {
    const owner = await this.activeOwner(subject.ownerUserId);
    if (!owner) return 0;
    const oldest = new Date(now.getTime() - REMINDER_MISSED_AFTER_MS - REMINDER_CATCH_UP_MS);
    // Giờ nhắc sát nửa đêm: mốc 30 phút rơi sang ngày hôm sau.
    const dates = new Set([
      localDateKey(oldest, subject.timezone),
      localDateKey(now, subject.timezone),
    ]);
    let created = 0;
    for (const date of dates) {
      const day = await this.reminders.dayForSubject(subject.id, subject.timezone, date);
      for (const item of day.items) {
        if (item.status !== 'pending') continue;
        const dueAt = localDateTimeToUtc(date, item.time, subject.timezone).getTime();
        const lateMs = now.getTime() - dueAt;
        const stage =
          lateMs >= 0 && lateMs < REMINDER_CATCH_UP_MS
            ? 'due'
            : lateMs >= REMINDER_MISSED_AFTER_MS &&
                lateMs < REMINDER_MISSED_AFTER_MS + REMINDER_CATCH_UP_MS
              ? 'missed'
              : null;
        // Lịch vừa tạo hoặc vừa bật sau giờ nhắc thì giờ đó không tính là đã bỏ lỡ.
        if (!stage || new Date(item.reminder.updatedAt).getTime() > dueAt) continue;
        const recipients =
          stage === 'due'
            ? [owner.id]
            : (await this.recipients(subject.id, owner.id)).filter((id) => id !== owner.id);
        created += await this.enqueue(
          subject.id,
          recipients,
          date,
          'care_rule',
          stage === 'due' ? `Đến giờ: ${item.reminder.title}` : `Chưa ghi nhận: ${item.reminder.title}`,
          stage === 'due'
            ? `Lịch nhắc lúc ${item.time}. Đánh dấu khi đã làm xong.`
            : `Lịch nhắc lúc ${item.time} đã quá 30 phút mà chưa ai đánh dấu. Có thể đã làm nhưng quên bấm.`,
          now,
          `reminder:${stage}:${item.reminder.id}:${item.time}`,
          // Màn hình khóa không nêu tên việc: tiêu đề do người dùng nhập có thể là tên thuốc.
          stage === 'due'
            ? { title: 'Đến giờ một việc cần làm', body: 'Mở ứng dụng để xem và đánh dấu.' }
            : { title: 'Có việc chưa được đánh dấu', body: 'Mở ứng dụng để xem lịch nhắc hôm nay.' },
        );
      }
    }
    return created;
  }

  /** Đã gửi trong ngày rồi thì thôi: tick mỗi phút không tính lại và không ghi audit nữa. */
  private async alreadySent(subjectId: string, date: string, rule: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: notificationOutbox.id })
      .from(notificationOutbox)
      .where(like(notificationOutbox.dedupeKey, `care:${subjectId}:${date}:%:in_app:${rule}`))
      .limit(1);
    return rows.length > 0;
  }

  private async processInactivity(
    subject: SubjectRow,
    owner: UserSummary,
    config: InactivityRuleConfig,
    date: string,
    now: Date,
  ): Promise<number> {
    if (await this.alreadySent(subject.id, date, 'care_rule')) return 0;
    const assignment = await this.openAssignment(subject.id);
    if (!assignment) {
      await this.auditSkip(subject.id, 'inactivity', date, 'no_device');
      return 0;
    }
    const policy = await this.policy.getActive();
    const lastSeen = assignment.device.lastSeenAt;
    if (!lastSeen || now.getTime() - lastSeen.getTime() > policy.value.offlineAfterSeconds * 1000) {
      await this.auditSkip(subject.id, 'inactivity', date, 'offline');
      return 0;
    }


    const window = inactivityWindowUtc(config, date, subject.timezone);
    const rows = await this.db
      .select({
        assignmentId: telemetry.assignmentId,
        bootId: telemetry.bootId,
        uptimeMs: telemetry.uptimeMs,
        measuredAt: telemetry.measuredAt,
        metrics: telemetry.metrics,
        quality: telemetry.quality,
      })
      .from(telemetry)
      .where(
        and(
          eq(telemetry.assignmentId, assignment.assignment.id),
          eq(telemetry.isQuarantined, false),
          isNotNull(telemetry.measuredAt),
          gte(telemetry.measuredAt, window.from),
          lte(telemetry.measuredAt, window.to),
        ),
      )
      .orderBy(asc(telemetry.measuredAt));
    const finding = assessInactivity(rows, window, {
      minSteps: config.minSteps,
      intervalSeconds: policy.value.heartbeatIntervalSeconds,
      assignmentStartedAt: new Map([[assignment.assignment.id, assignment.assignment.startedAt]]),
    });
    if (finding.kind !== 'inactive') {
      await this.auditSkip(subject.id, 'inactivity', date, finding.kind);
      return 0;
    }

    const recipients = await this.recipients(subject.id, owner.id);
    if (recipients.length === 0) {
      await this.auditSkip(subject.id, 'inactivity', date, 'no_recipient');
      return 0;
    }
    const title = 'Nhắc vận động nhẹ';
    const body = `Trong khung ${config.windowStart}–${config.windowEnd} hôm nay, hệ thống chưa ghi nhận đủ vận động theo cài đặt của bạn. Đây là nhắc nhẹ, không phải cảnh báo khẩn.`;
    const created = await this.enqueue(subject.id, recipients, date, 'care_rule', title, body, now);
    await this.auditNotification(subject.id, 'inactivity', date, created);
    return created;
  }

  /**
   * Mỗi người nhận một bản dựng theo đúng quyền và mốc chia sẻ của họ: người thân
   * vừa được chia sẻ hôm qua không đọc được số đo của cả tuần qua bản tin.
   */
  private async processDigest(
    subject: SubjectRow,
    owner: UserSummary,
    rule: DigestKind,
    date: string,
    now: Date,
  ): Promise<number> {
    if (await this.alreadySent(subject.id, date, rule)) return 0;
    // FR-20: người thân cần cả quyền xem số đo lẫn quyền xem phần tổng hợp của trợ lý.
    const recipients = await this.recipients(subject.id, owner.id, { needAi: true });
    if (recipients.length === 0) {
      await this.auditSkip(subject.id, rule, date, 'no_recipient');
      return 0;
    }
    const openRows = await this.db
      .select({ total: count() })
      .from(incidents)
      .where(
        and(
          eq(incidents.subjectId, subject.id),
          inArray(incidents.state, [...INCIDENT_ACTIVE_STATES]),
        ),
      );
    const openAlerts = openRows[0]?.total ?? 0;

    // Dựng xong hết mới ghi: lỗi giữa chừng thì phút sau làm lại cho tất cả.
    const firstDate = rule === 'care_digest' ? date : addDays(date, 1 - WEEK_DAYS);
    const periodStart = localDateTimeToUtc(firstDate, '00:00', subject.timezone);
    const messages: Array<{ userId: string; body: string }> = [];
    for (const userId of recipients) {
      const { effectiveFrom } = await this.access.requireMeasurementsHistory(
        userId,
        subject.id,
        null,
        now,
      );
      // Không nói rõ thì "không có số đo" của người vừa được chia sẻ bị đọc thành thiết bị hỏng.
      const since =
        effectiveFrom > periodStart &&
        `Bản này chỉ tính từ lúc bạn được chia sẻ dữ liệu: ${localTimeKey(effectiveFrom, subject.timezone)} ngày ${formatDateVi(localDateKey(effectiveFrom, subject.timezone))}.`;
      const lines =
        rule === 'care_digest'
          ? await this.dailyDigestLines(userId, subject, date, openAlerts, now)
          : await this.weeklyDigestLines(userId, subject, date, openAlerts, effectiveFrom, now);
      const title =
        rule === 'care_digest'
          ? `Bản tin chăm sóc ngày ${formatDateVi(date)}.`
          : `Bản tin chăm sóc 7 ngày, từ ${formatDateVi(firstDate)} đến ${formatDateVi(date)}.`;
      messages.push({ userId, body: [title, since, ...lines].filter(Boolean).join('\n') });
    }
    let created = 0;
    for (const { userId, body } of messages) {
      created += await this.enqueue(
        subject.id,
        [userId],
        date,
        'care_digest',
        rule === 'care_digest' ? 'Bản tin chăm sóc cuối ngày' : 'Bản tin chăm sóc cuối tuần',
        body,
        now,
        rule,
      );
    }
    await this.auditNotification(subject.id, rule, date, created);
    return created;
  }

  private async dailyDigestLines(
    userId: string,
    subject: SubjectRow,
    date: string,
    openAlerts: number,
    now: Date,
  ): Promise<Array<string | false>> {
    const [day, summary] = await Promise.all([
      this.reminders.dayForSubject(subject.id, subject.timezone, date),
      this.measurements.dailySummary(userId, subject.id, date, now),
    ]);

    const localTime = localTimeKey(now, subject.timezone);
    const items = day.items.filter((item) => item.time <= localTime);
    const done = items.filter((item) => item.status === 'done').length;
    const skipped = items.filter((item) => item.status === 'skipped').length;
    const pending = items.filter((item) => item.status === 'pending').length;

    const missingMinutes = Math.round(
      summary.gaps.reduce(
        (total, gap) => total + (new Date(gap.to).getTime() - new Date(gap.from).getTime()),
        0,
      ) / 60_000,
    );
    return [
      items.length === 0
        ? 'Hôm nay không có lịch nhắc đã tới giờ.'
        : `Việc đã ghi nhận: ${done + skipped}/${items.length} (đã làm ${done}, bỏ qua ${skipped}); chưa ghi nhận: ${pending}.`,
      summary.steps.completeness === 'unavailable'
        ? 'Bước chân: không có dữ liệu.'
        : `Bước chân: ${formatNumber(summary.steps.total)}${summary.steps.completeness === 'complete' ? '' : ' (chưa đủ, có lúc mất dữ liệu)'}.`,
      missingMinutes > 0
        ? `Không có dữ liệu trong ${formatDuration(missingMinutes)}, chia làm ${summary.gaps.length} lần.`
        : 'Thiết bị gửi dữ liệu đều trong ngày.',
      batteryLine(summary.batteryPercent),
      summary.incidents === null ? ALERTS_NOT_SHARED : `Cảnh báo đang mở: ${openAlerts}.`,
      summary.source === 'synthetic' && 'Nguồn dữ liệu: mô phỏng.',
    ];
  }

  /** 7 ngày kết thúc vào ngày gửi, theo giờ hồ sơ. */
  private async weeklyDigestLines(
    userId: string,
    subject: SubjectRow,
    date: string,
    openAlerts: number,
    effectiveFrom: Date,
    now: Date,
  ): Promise<Array<string | false>> {
    const [insights, today, adherence] = await Promise.all([
      this.measurements.insights(userId, subject.id, { days: WEEK_DAYS }, now),
      this.measurements.dailySummary(userId, subject.id, date, now),
      this.reminders.adherenceForSubject(
        subject.id,
        subject.timezone,
        WEEK_DAYS,
        effectiveFrom,
        now,
      ),
    ]);
    const { summary } = insights;
    // Ngày trước mốc chia sẻ có 0 mẫu kỳ vọng: không phải là ngày không đeo máy.
    const sharedDays = insights.days.filter((day) => day.coverage.expectedCount > 0);
    const stepDays = sharedDays.filter((day) => day.steps.completeness !== 'unavailable');
    const stepsPartial = sharedDays.some((day) => day.steps.completeness !== 'complete');
    const { scheduled, done, skipped, pending } = adherence.totals;

    return [
      summary.dataDays === 0
        ? 'Chưa nhận được số đo nào.'
        : `Có số đo ${summary.dataDays}/${sharedDays.length} ngày, trung bình nhận được ${formatNumber(summary.avgCoveragePercent)}% số lần đo mỗi ngày.`,
      scheduled === 0
        ? 'Không có lịch nhắc nào tới giờ.'
        : `Việc đã ghi nhận: ${done + skipped}/${scheduled} (đã làm ${done}, bỏ qua ${skipped}); chưa ghi nhận: ${pending}.`,
      stepDays.length === 0
        ? 'Bước chân: không có dữ liệu.'
        : `Bước chân: ${formatNumber(summary.totalSteps)}, trung bình ${formatNumber(Math.round(summary.totalSteps / stepDays.length))} mỗi ngày có đo${stepsPartial ? ' (chưa đủ, có lúc mất dữ liệu)' : ''}.`,
      batteryLine(today.batteryPercent),
      summary.incidentsTotal === null
        ? ALERTS_NOT_SHARED
        : `Cảnh báo ghi nhận: ${summary.incidentsTotal}. Đang mở: ${openAlerts}.`,
      summary.syntheticDays > 0 && 'Nguồn dữ liệu: có số đo mô phỏng.',
    ];
  }

  /** Chủ hồ sơ còn active; nếu không, không gửi thay người khác. */
  private async activeOwner(ownerUserId: string): Promise<UserSummary | null> {
    const rows = await this.db.select().from(users).where(eq(users.id, ownerUserId)).limit(1);
    const row = rows[0];
    if (!row || row.status !== 'active') return null;
    return {
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      role: row.role,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async openAssignment(
    subjectId: string,
  ): Promise<{
    assignment: typeof deviceAssignments.$inferSelect;
    device: typeof devices.$inferSelect;
  } | null> {
    const rows = await this.db
      .select({ assignment: deviceAssignments, device: devices })
      .from(deviceAssignments)
      .innerJoin(devices, eq(devices.id, deviceAssignments.deviceId))
      .where(
        and(
          eq(deviceAssignments.subjectId, subjectId),
          isNull(deviceAssignments.endedAt),
          eq(devices.status, 'active'),
        ),
      )
      .orderBy(desc(deviceAssignments.startedAt))
      .limit(1);
    return rows[0] ?? null;
  }

  /** Chủ hồ sơ + caregiver active còn `canViewMeasurements` (D3: dùng lại quyền này). */
  private async recipients(
    subjectId: string,
    ownerUserId: string,
    { needAi = false }: { needAi?: boolean } = {},
  ): Promise<string[]> {
    const links = await this.db
      .select({ userId: careLinks.caregiverUserId, permissions: careLinks.permissions })
      .from(careLinks)
      .innerJoin(users, eq(users.id, careLinks.caregiverUserId))
      .where(
        and(
          eq(careLinks.subjectId, subjectId),
          eq(careLinks.status, 'active'),
          isNull(careLinks.revokedAt),
          eq(users.status, 'active'),
        ),
      );
    const result = new Set<string>();
    const owner = await this.db
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, ownerUserId))
      .limit(1);
    if (owner[0]?.status === 'active') result.add(ownerUserId);
    for (const link of links) {
      const permissions = normalizeCarePermissions(link.permissions);
      if (canViewMeasurements(permissions) && (!needAi || permissions.canViewAi)) {
        result.add(link.userId);
      }
    }
    return [...result];
  }

  private async enqueue(
    subjectId: string,
    recipients: string[],
    date: string,
    kind: 'care_rule' | 'care_digest',
    title: string,
    body: string,
    now: Date,
    dedupeScope: string = kind,
    /** Có thì gửi thêm qua thông báo đẩy; hộp thư trong ứng dụng luôn có đủ nội dung. */
    push: { title: string; body: string } | null = null,
  ): Promise<number> {
    const pushRecipients =
      push && this.env.WEB_PUSH_ENABLED
        ? await listPushRecipientIds(this.db, recipients)
        : new Set<string>();
    for (const recipientUserId of pushRecipients) {
      await this.db
        .insert(notificationOutbox)
        .values({
          subjectId,
          recipientUserId,
          kind,
          ...push,
          channel: 'web_push',
          status: 'pending',
          nextAttemptAt: now,
          dedupeKey: `care:${subjectId}:${date}:${recipientUserId}:web_push:${dedupeScope}`,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();
    }
    let created = 0;
    for (const recipientUserId of recipients) {
      const dedupeKey = `care:${subjectId}:${date}:${recipientUserId}:in_app:${dedupeScope}`;
      const rows = await this.db
        .insert(notificationOutbox)
        .values({
          subjectId,
          incidentId: null,
          revision: null,
          recipientUserId,
          kind,
          title,
          body,
          channel: 'in_app',
          status: 'pending',
          attempts: 0,
          nextAttemptAt: now,
          dedupeKey,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: notificationOutbox.id });
      created += rows.length;
    }
    return created;
  }

  private async auditNotification(
    subjectId: string,
    kind: 'inactivity' | DigestKind,
    date: string,
    recipients: number,
  ): Promise<void> {
    if (recipients === 0) return;
    await this.audit.record({
      actorKind: 'system',
      action: 'care_rule.notification',
      targetType: 'subject',
      targetId: subjectId,
      outcome: 'success',
      metadata: { rule: kind, date, recipients },
    });
  }

  /** Chỉ ghi audit một lần/ngày/lý do để scheduler 60 giây không spam bảng audit. */
  private async auditSkip(
    subjectId: string,
    rule: string,
    date: string,
    reason: string,
  ): Promise<void> {
    const existing = await this.db
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.action, 'care_rule.skipped'),
          eq(auditLogs.targetId, subjectId),
          sql`${auditLogs.metadata}->>'rule' = ${rule}`,
          sql`${auditLogs.metadata}->>'date' = ${date}`,
          sql`${auditLogs.metadata}->>'reason' = ${reason}`,
        ),
      )
      .limit(1);
    if (existing.length > 0) return;
    await this.audit.record({
      actorKind: 'system',
      action: 'care_rule.skipped',
      targetType: 'subject',
      targetId: subjectId,
      outcome: 'success',
      metadata: { rule, date, reason },
    });
  }
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
}

function batteryLine(percent: number | null): string {
  return percent === null ? 'Pin: chưa biết.' : `Pin lần đo cuối: ${percent}%.`;
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} phút`;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}
