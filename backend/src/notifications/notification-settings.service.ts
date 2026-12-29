import { Inject, Injectable } from '@nestjs/common';
import { isIP } from 'node:net';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import {
  notificationPreferencesSchema,
  pushSubscriptionListSchema,
  pushSubscriptionViewSchema,
  type NotificationPreferences,
  type NotificationPreferencesUpdate,
  type PushSubscriptionInput,
  type PushSubscriptionList,
  type PushSubscriptionView,
  type PushTestResult,
} from '@heart-iot/contracts/notification-preferences';
import { DB, type AppDb } from '../database/database';
import { notificationPreferences, pushSubscriptions, sessions } from '../database/schema';
import { AuditService } from '../access/audit.service';
import { AppError } from '../common/app-error';
import { ENV, type AppEnv } from '../config/env';
import { isUniqueViolation } from '../database/errors';
import { PUSH_TRANSPORT, PushTransportError, type PushTransport } from './push-transport';

const MAX_SUBSCRIPTIONS = 20;
/** Gửi thử gọi ra dịch vụ đẩy bên ngoài nên giới hạn nhẹ, trong bộ nhớ một tiến trình. */
const TESTS_PER_MINUTE = 5;

function assertSafePushEndpoint(endpoint: string): void {
  const url = new URL(endpoint);
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  // Chặn SSRF cơ bản: endpoint push phải là hostname công khai, không phải IP/localhost.
  if (
    isIP(host) !== 0 ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw AppError.validation('Endpoint push không hợp lệ.');
  }
}

function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host.slice(0, 255);
  } catch {
    return 'unknown';
  }
}

@Injectable()
export class NotificationSettingsService {
  constructor(
    @Inject(DB) private readonly db: AppDb,
    @Inject(ENV) private readonly env: AppEnv,
    private readonly audit: AuditService,
    @Inject(PUSH_TRANSPORT) private readonly push: PushTransport,
  ) {}

  private readonly tests = new Map<string, number[]>();

  async getPreferences(userId: string): Promise<NotificationPreferences> {
    const rows = await this.db
      .select({
        webPushEnabled: notificationPreferences.webPushEnabled,
        webPushCareEnabled: notificationPreferences.webPushCareEnabled,
      })
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, userId))
      .limit(1);
    return notificationPreferencesSchema.parse({
      inApp: true,
      webPush: rows[0]?.webPushEnabled ?? false,
      webPushCare: rows[0]?.webPushCareEnabled ?? false,
      webPushAvailable: this.env.WEB_PUSH_ENABLED,
      webPushPublicKey: this.env.WEB_PUSH_ENABLED
        ? (this.env.WEB_PUSH_VAPID_PUBLIC_KEY ?? null)
        : null,
    });
  }

  async updatePreferences(
    userId: string,
    input: NotificationPreferencesUpdate,
  ): Promise<NotificationPreferences> {
    if ((input.webPush === true || input.webPushCare === true) && !this.env.WEB_PUSH_ENABLED) {
      throw AppError.conflict('Web Push chưa được bật trên máy chủ.');
    }
    const existingRows = await this.db
      .select({
        webPushEnabled: notificationPreferences.webPushEnabled,
        webPushCareEnabled: notificationPreferences.webPushCareEnabled,
      })
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, userId))
      .limit(1);
    const nextWebPush = input.webPush ?? existingRows[0]?.webPushEnabled ?? false;
    const nextWebPushCare = input.webPushCare ?? existingRows[0]?.webPushCareEnabled ?? false;
    const now = new Date();
    await this.db
      .insert(notificationPreferences)
      .values({
        userId,
        webPushEnabled: nextWebPush,
        webPushCareEnabled: nextWebPushCare,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: notificationPreferences.userId,
        set: {
          webPushEnabled: nextWebPush,
          webPushCareEnabled: nextWebPushCare,
          updatedAt: now,
        },
      });
    await this.audit.record({
      actorUserId: userId,
      actorKind: 'user',
      action: 'notification_preferences.update',
      targetType: 'user',
      targetId: userId,
      outcome: 'success',
      metadata: { webPush: nextWebPush, webPushCare: nextWebPushCare },
    });
    return this.getPreferences(userId);
  }

  async listSubscriptions(userId: string): Promise<PushSubscriptionList> {
    const rows = await this.db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        createdAt: pushSubscriptions.createdAt,
        lastUsedAt: pushSubscriptions.lastUsedAt,
      })
      .from(pushSubscriptions)
      .leftJoin(sessions, eq(sessions.id, pushSubscriptions.sessionId))
      .where(and(eq(pushSubscriptions.userId, userId), isNull(sessions.revokedAt)))
      .orderBy(desc(pushSubscriptions.createdAt));
    return pushSubscriptionListSchema.parse({
      available: this.env.WEB_PUSH_ENABLED,
      items: rows.map((row) => this.toView(row)),
    });
  }

  async addSubscription(
    userId: string,
    input: PushSubscriptionInput,
    sessionId: string | null,
    userAgent: string | undefined,
  ): Promise<PushSubscriptionView> {
    if (!this.env.WEB_PUSH_ENABLED) {
      throw AppError.conflict('Web Push chưa được bật trên máy chủ.');
    }
    assertSafePushEndpoint(input.endpoint);
    const existing = await this.db
      .select({
        id: pushSubscriptions.id,
        userId: pushSubscriptions.userId,
        revokedAt: sessions.revokedAt,
      })
      .from(pushSubscriptions)
      .leftJoin(sessions, eq(sessions.id, pushSubscriptions.sessionId))
      .where(eq(pushSubscriptions.endpoint, input.endpoint))
      .limit(1);
    let found = existing[0];
    if (found && found.userId !== userId && found.revokedAt !== null) {
      // Người trước đã đăng xuất khỏi trình duyệt này: gỡ đăng ký cũ của họ.
      await this.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, found.id));
      found = undefined;
    }
    if (found && found.userId !== userId) {
      // Endpoint là capability URL của một trình duyệt; không chuyển chủ âm thầm.
      throw AppError.conflict('Không thể đăng ký thiết bị nhận thông báo này.');
    }
    if (found) {
      const updated = await this.db
        .update(pushSubscriptions)
        .set({
          sessionId,
          p256dh: input.keys.p256dh,
          auth: input.keys.auth,
          userAgent: userAgent?.slice(0, 300) ?? null,
          updatedAt: new Date(),
        })
        .where(eq(pushSubscriptions.id, found.id))
        .returning();
      const row = updated[0]!;
      await this.audit.record({
        actorUserId: userId,
        actorKind: 'user',
        action: 'push_subscription.update',
        targetType: 'push_subscription',
        targetId: row.id,
        outcome: 'success',
        metadata: { host: endpointHost(input.endpoint) },
      });
      return this.toView(row);
    }

    const counts = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, userId));
    if ((counts[0]?.count ?? 0) >= MAX_SUBSCRIPTIONS) {
      throw AppError.conflict('Đã đạt giới hạn thiết bị nhận thông báo.');
    }

    try {
      const inserted = await this.db
        .insert(pushSubscriptions)
        .values({
          userId,
          sessionId,
          endpoint: input.endpoint,
          p256dh: input.keys.p256dh,
          auth: input.keys.auth,
          userAgent: userAgent?.slice(0, 300) ?? null,
        })
        .returning();
      const row = inserted[0]!;
      await this.audit.record({
        actorUserId: userId,
        actorKind: 'user',
        action: 'push_subscription.add',
        targetType: 'push_subscription',
        targetId: row.id,
        outcome: 'success',
        metadata: { host: endpointHost(input.endpoint) },
      });
      return this.toView(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw AppError.conflict('Không thể đăng ký thiết bị nhận thông báo này.');
      }
      throw error;
    }
  }

  async removeSubscription(userId: string, subscriptionId: string): Promise<void> {
    const rows = await this.db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.id, subscriptionId),
          eq(pushSubscriptions.userId, userId),
        ),
      )
      .returning({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint });
    const row = rows[0];
    if (!row) throw AppError.notFound('Không tìm thấy thiết bị nhận thông báo.');
    await this.audit.record({
      actorUserId: userId,
      actorKind: 'user',
      action: 'push_subscription.remove',
      targetType: 'push_subscription',
      targetId: row.id,
      outcome: 'success',
      metadata: { host: endpointHost(row.endpoint) },
    });
  }

  /** Gửi thử để người dùng biết chắc máy này nhận được, thay vì đợi tới lúc có sự cố. */
  async testSubscription(userId: string, subscriptionId: string): Promise<PushTestResult> {
    if (!this.env.WEB_PUSH_ENABLED) {
      throw AppError.conflict('Web Push chưa được bật trên máy chủ.');
    }
    const now = Date.now();
    const recent = (this.tests.get(userId) ?? []).filter((time) => now - time < 60_000);
    if (recent.length >= TESTS_PER_MINUTE) {
      throw AppError.rateLimited('Bạn vừa gửi thử nhiều lần. Đợi một phút rồi thử lại.');
    }
    const [row] = await this.db
      .select()
      .from(pushSubscriptions)
      .where(and(eq(pushSubscriptions.id, subscriptionId), eq(pushSubscriptions.userId, userId)))
      .limit(1);
    if (!row) throw AppError.notFound('Không tìm thấy thiết bị nhận thông báo.');
    this.tests.set(userId, [...recent, now]);
    try {
      await this.push.send(row, {
        title: 'Thông báo thử',
        body: 'Máy này sẽ nhận cảnh báo cả khi bạn đóng ứng dụng.',
        url: '/app/alerts',
        tag: 'push-test',
      });
      return { status: 'sent' };
    } catch (error) {
      const code = error instanceof PushTransportError ? error.statusCode : null;
      if (code !== 404 && code !== 410) return { status: 'failed' };
      await this.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, row.id));
      return { status: 'gone' };
    }
  }

  private toView(row: {
    id: string;
    endpoint: string;
    createdAt: Date;
    lastUsedAt: Date | null;
  }): PushSubscriptionView {
    return pushSubscriptionViewSchema.parse({
      id: row.id,
      endpointHost: endpointHost(row.endpoint),
      createdAt: row.createdAt.toISOString(),
      lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    });
  }
}
