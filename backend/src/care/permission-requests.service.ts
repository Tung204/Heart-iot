import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gt, isNull } from 'drizzle-orm';
import {
  dropUnusablePermissions,
  normalizeCarePermissions,
  type UserSummary,
} from '@heart-iot/contracts';
import {
  PERMISSION_REQUESTS_PER_DAY,
  describePermissionAsk,
  missingFromAsk,
  permissionRequestListSchema,
  permissionRequestSchema,
  withRequiredPermissions,
  type CreatePermissionRequestInput,
  type DecidePermissionRequestInput,
  type PermissionAsk,
  type PermissionRequest,
  type PermissionRequestList,
} from '@heart-iot/contracts/care';
import { AccessService } from '../access/access.service';
import { AuditService } from '../access/audit.service';
import { AppError } from '../common/app-error';
import { DB, type AppDb } from '../database/database';
import {
  careLinks,
  notificationOutbox,
  permissionRequests,
  users,
  type CareLinkRow,
} from '../database/schema';
import { LinkPermissionsService, type CareTx } from './link-permissions.service';

type RequestRow = typeof permissionRequests.$inferSelect;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Người thân xin thêm quyền (FR-02). Yêu cầu chỉ là lời xin: quyền chỉ đổi khi chủ hồ sơ
 * bấm lưu, và họ có thể cấp ít hơn. Mỗi liên kết có tối đa một yêu cầu đang chờ.
 */
@Injectable()
export class PermissionRequestsService {
  constructor(
    @Inject(DB) private readonly db: AppDb,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly links: LinkPermissionsService,
  ) {}

  /** Chủ hồ sơ thấy mọi yêu cầu đang chờ; người thân chỉ thấy yêu cầu gần nhất của mình. */
  async list(user: UserSummary, subjectId: string): Promise<PermissionRequestList> {
    const access = await this.access.requireSubject(user.id, subjectId);
    const owner = access.role === 'owner';
    const rows = await this.db
      .select({ request: permissionRequests, link: careLinks, name: users.displayName })
      .from(permissionRequests)
      .innerJoin(careLinks, eq(careLinks.id, permissionRequests.careLinkId))
      .innerJoin(users, eq(users.id, careLinks.caregiverUserId))
      .where(
        and(
          eq(careLinks.subjectId, subjectId),
          eq(careLinks.status, 'active'),
          isNull(careLinks.revokedAt),
          owner
            ? eq(permissionRequests.status, 'pending')
            : eq(careLinks.caregiverUserId, user.id),
        ),
      )
      .orderBy(owner ? asc(permissionRequests.createdAt) : desc(permissionRequests.createdAt))
      .limit(owner ? 100 : 1);
    return permissionRequestListSchema.parse({
      items: rows.map((row) => this.toView(row.request, row.link, row.name)),
    });
  }

  async create(
    user: UserSummary,
    subjectId: string,
    input: CreatePermissionRequestInput,
  ): Promise<PermissionRequest> {
    const access = await this.access.requireSubject(user.id, subjectId);
    if (access.role === 'owner') {
      throw AppError.forbidden('Bạn là người quản lý nên đã có đủ quyền.');
    }
    const result = await this.db.transaction(async (tx) => {
      const link = await this.links.lockActive(tx, subjectId, { caregiverUserId: user.id });
      if (!link) throw AppError.notFound('Không tìm thấy hồ sơ hoặc bạn không có quyền truy cập.');
      const current = normalizeCarePermissions(link.permissions);
      const ask = missingFromAsk(current, withRequiredPermissions(input.ask));
      if (Object.keys(ask).length === 0) {
        throw AppError.validation('Bạn đã có các quyền này rồi.');
      }

      const existing = await tx
        .select({ id: permissionRequests.id })
        .from(permissionRequests)
        .where(
          and(eq(permissionRequests.careLinkId, link.id), eq(permissionRequests.status, 'pending')),
        )
        .limit(1);
      if (existing[0]) {
        throw AppError.conflict('Bạn đang có một yêu cầu chờ trả lời. Rút lại nếu muốn xin khác đi.');
      }
      const recent = await tx
        .select({ total: count() })
        .from(permissionRequests)
        .where(
          and(
            eq(permissionRequests.careLinkId, link.id),
            gt(permissionRequests.createdAt, new Date(Date.now() - DAY_MS)),
          ),
        );
      if ((recent[0]?.total ?? 0) >= PERMISSION_REQUESTS_PER_DAY) {
        throw AppError.rateLimited(
          `Mỗi ngày chỉ gửi được ${PERMISSION_REQUESTS_PER_DAY} yêu cầu. Hãy trao đổi trực tiếp với người quản lý.`,
        );
      }

      const inserted = await tx
        .insert(permissionRequests)
        .values({ careLinkId: link.id, ask, note: input.note || null })
        .returning();
      const request = inserted[0]!;
      const parts = [
        `Hồ sơ ${access.subject.displayName}. Xin: ${describePermissionAsk(ask).join(', ')}.`,
      ];
      if (request.note) parts.push(`Lời nhắn: “${request.note}”`);
      await this.notify(tx, request, subjectId, access.subject.ownerUserId, {
        title: `${user.displayName} xin thêm quyền xem`,
        body: parts.join('\n'),
      });
      // Lời nhắn là chữ tự do của người dùng nên không ghi vào audit.
      await this.record(tx, user.id, 'permission_request.create', request, { subjectId, ask });
      return this.toView(request, link, user.displayName);
    });
    return permissionRequestSchema.parse(result);
  }

  async decide(
    user: UserSummary,
    subjectId: string,
    requestId: string,
    input: DecidePermissionRequestInput,
  ): Promise<PermissionRequest> {
    const access = await this.access.requireSubject(user.id, subjectId);
    if (access.role !== 'owner') {
      throw AppError.forbidden('Chỉ người quản lý được trả lời yêu cầu này.');
    }
    const result = await this.db.transaction(async (tx) => {
      const { request, link } = await this.lockRequest(tx, subjectId, requestId);
      this.assertPending(request);
      const name = await this.caregiverName(tx, link);
      if (input.decision === 'decline') {
        return this.toView(await this.close(tx, user.id, request, link, 'declined'), link, name);
      }

      const next = dropUnusablePermissions(input.permissions);
      const before = Object.keys(
        missingFromAsk(normalizeCarePermissions(link.permissions), request.ask),
      );
      const after = Object.keys(missingFromAsk(next, request.ask));
      if (after.length >= before.length) {
        throw AppError.validation(
          'Bạn chưa cấp thêm quyền nào được xin. Chọn ít nhất một quyền, hoặc bấm Từ chối.',
        );
      }
      const updated = await this.links.apply(tx, user.id, link, next);
      return this.toView(await this.close(tx, user.id, request, updated, 'approved'), updated, name);
    });
    return permissionRequestSchema.parse(result);
  }

  /** Người thân rút lại; rút hai lần coi như một. */
  async withdraw(user: UserSummary, subjectId: string, requestId: string): Promise<void> {
    await this.access.requireSubject(user.id, subjectId);
    await this.db.transaction(async (tx) => {
      const { request, link } = await this.lockRequest(tx, subjectId, requestId);
      // Yêu cầu của người khác: trả như không tồn tại.
      if (link.caregiverUserId !== user.id) throw AppError.notFound('Không tìm thấy yêu cầu.');
      if (request.status === 'withdrawn') return;
      this.assertPending(request);
      await tx
        .update(permissionRequests)
        .set({ status: 'withdrawn', decidedAt: new Date() })
        .where(eq(permissionRequests.id, request.id));
      await this.record(tx, user.id, 'permission_request.withdraw', request, { subjectId });
    });
  }

  /** Chủ hồ sơ tự sửa quyền và đã cấp đủ thứ được xin thì yêu cầu coi như được đồng ý. */
  async settle(tx: CareTx, actorUserId: string, link: CareLinkRow): Promise<void> {
    const rows = await tx
      .select()
      .from(permissionRequests)
      .where(
        and(eq(permissionRequests.careLinkId, link.id), eq(permissionRequests.status, 'pending')),
      )
      .for('update')
      .limit(1);
    const request = rows[0];
    if (!request) return;
    const missing = missingFromAsk(normalizeCarePermissions(link.permissions), request.ask);
    if (Object.keys(missing).length > 0) return;
    await this.close(tx, actorUserId, request, link, 'approved');
  }

  private async close(
    tx: CareTx,
    actorUserId: string,
    request: RequestRow,
    link: CareLinkRow,
    status: 'approved' | 'declined',
  ): Promise<RequestRow> {
    const updated = await tx
      .update(permissionRequests)
      .set({ status, decidedAt: new Date() })
      .where(eq(permissionRequests.id, request.id))
      .returning();
    const missing = missingFromAsk(normalizeCarePermissions(link.permissions), request.ask);
    const granted = Object.fromEntries(
      Object.entries(request.ask).filter(([key]) => !(key in missing)),
    ) as PermissionAsk;
    const parts =
      status === 'declined'
        ? ['Quyền hiện tại của bạn không đổi.']
        : [`Bạn được cấp: ${describePermissionAsk(granted).join(', ')}.`];
    if (status === 'approved' && Object.keys(missing).length > 0) {
      parts.push(`Chưa được cấp: ${describePermissionAsk(missing).join(', ')}.`);
    }
    await this.notify(tx, request, link.subjectId, link.caregiverUserId, {
      title:
        status === 'approved'
          ? 'Người quản lý đã cấp thêm quyền cho bạn'
          : 'Người quản lý chưa đồng ý cấp thêm quyền',
      body: parts.join('\n'),
    });
    await this.record(tx, actorUserId, 'permission_request.decide', request, {
      subjectId: link.subjectId,
      status,
      ask: request.ask,
    });
    return updated[0]!;
  }

  /** Khóa liên kết trước rồi mới tới yêu cầu, cùng thứ tự với lúc sửa quyền và lúc xin. */
  private async lockRequest(
    tx: CareTx,
    subjectId: string,
    requestId: string,
  ): Promise<{ request: RequestRow; link: CareLinkRow }> {
    const found = await tx
      .select({ careLinkId: permissionRequests.careLinkId })
      .from(permissionRequests)
      .where(eq(permissionRequests.id, requestId))
      .limit(1);
    const link = found[0]
      ? await this.links.lockActive(tx, subjectId, { linkId: found[0].careLinkId })
      : null;
    if (!link) throw AppError.notFound('Không tìm thấy yêu cầu.');
    const rows = await tx
      .select()
      .from(permissionRequests)
      .where(eq(permissionRequests.id, requestId))
      .for('update')
      .limit(1);
    return { request: rows[0]!, link };
  }

  private assertPending(request: RequestRow): void {
    if (request.status === 'pending') return;
    throw AppError.conflict(
      request.status === 'withdrawn'
        ? 'Người thân đã rút lại yêu cầu này.'
        : 'Yêu cầu này đã được trả lời.',
    );
  }

  private async caregiverName(tx: CareTx, link: CareLinkRow): Promise<string> {
    const rows = await tx
      .select({ name: users.displayName })
      .from(users)
      .where(eq(users.id, link.caregiverUserId))
      .limit(1);
    return rows[0]!.name;
  }

  private async notify(
    tx: CareTx,
    request: RequestRow,
    subjectId: string,
    recipientUserId: string,
    message: { title: string; body: string },
  ): Promise<void> {
    await tx.insert(notificationOutbox).values({
      subjectId,
      recipientUserId,
      kind: 'sharing',
      ...message,
      channel: 'in_app',
      dedupeKey: `sharing:${request.id}:${recipientUserId}`,
    });
  }

  private async record(
    tx: CareTx,
    actorUserId: string,
    action: string,
    request: RequestRow,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.audit.record(
      {
        actorUserId,
        actorKind: 'user',
        action,
        targetType: 'permission_request',
        targetId: request.id,
        outcome: 'success',
        metadata,
      },
      tx,
    );
  }

  private toView(request: RequestRow, link: CareLinkRow, caregiverName: string): PermissionRequest {
    return {
      id: request.id,
      subjectId: link.subjectId,
      careLinkId: link.id,
      caregiverName,
      ask: request.ask,
      note: request.note,
      status: request.status as PermissionRequest['status'],
      createdAt: request.createdAt.toISOString(),
      decidedAt: request.decidedAt ? request.decidedAt.toISOString() : null,
    };
  }
}
