import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import type { SubjectRole, UserSummary } from '@heart-iot/contracts';
import { dropUnusablePermissions, normalizeCarePermissions } from '@heart-iot/contracts';
import {
  careLinkListSchema,
  careLinkSummarySchema,
  invitationCreatedSchema,
  invitationListSchema,
  invitationSummarySchema,
  publicInvitationSchema,
  type AcceptInvitationInput,
  type CareLinkSummary,
  type CreateInvitationInput,
  type InvitationCreated,
  type InvitationList,
  type InvitationStatus,
  type InvitationSummary,
  type PublicInvitation,
  type UpdateCareLinkInput,
  type UpdateInvitationInput,
} from '@heart-iot/contracts/care';
import { DB, type AppDb } from '../database/database';
import { careLinks, invitations, realtimeEvents, subjects, users } from '../database/schema';
import type { CareLinkRow } from '../database/schema';
import { AppError } from '../common/app-error';
import { AccessService } from '../access/access.service';
import { AuditService } from '../access/audit.service';
import { normalizeEmail, sha256 } from '../auth/password';
import { toUserSummary } from '../auth/auth.service';
import { isUniqueViolation } from '../database/errors';
import { ENV, type AppEnv } from '../config/env';
import {
  LinkPermissionsService,
  permissionChanges,
  type CareTx,
} from './link-permissions.service';
import { PermissionRequestsService } from './permission-requests.service';

type InvitationRow = typeof invitations.$inferSelect;

function invitationStatus(row: InvitationRow, now: Date): InvitationStatus {
  if (row.acceptedAt) return 'accepted';
  if (row.revokedAt) return 'revoked';
  if (row.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'pending';
}

function toInvitationSummary(row: InvitationRow, now = new Date()): InvitationSummary {
  return {
    id: row.id,
    subjectId: row.subjectId,
    email: row.email,
    permissions: normalizeCarePermissions(row.permissions),
    status: invitationStatus(row, now),
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
  };
}

function toCareLinkSummary(link: CareLinkRow, caregiver: UserSummary): CareLinkSummary {
  return {
    id: link.id,
    subjectId: link.subjectId,
    caregiver,
    permissions: normalizeCarePermissions(link.permissions),
    status: link.status,
    sharedFrom: link.sharedFrom.toISOString(),
    acceptedAt: link.acceptedAt ? link.acceptedAt.toISOString() : null,
    revokedAt: link.revokedAt ? link.revokedAt.toISOString() : null,
  };
}

@Injectable()
export class CareService {
  constructor(
    @Inject(DB) private readonly db: AppDb,
    @Inject(ENV) private readonly env: AppEnv,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly links: LinkPermissionsService,
    private readonly requests: PermissionRequestsService,
  ) {}

  async createInvitation(
    user: UserSummary,
    subjectId: string,
    input: CreateInvitationInput,
  ): Promise<InvitationCreated> {
    const access = await this.access.requireSubject(user.id, subjectId);
    this.assertOwner(access.role);
    const emailNormalized = normalizeEmail(input.email);

    const ownerRows = await this.db
      .select({ emailNormalized: users.emailNormalized })
      .from(users)
      .where(eq(users.id, access.subject.ownerUserId))
      .limit(1);
    if (ownerRows[0]?.emailNormalized === emailNormalized) {
      throw AppError.validation('Không thể mời chính người quản lý xem cùng.');
    }

    const activeLinkRows = await this.db
      .select({ id: careLinks.id })
      .from(careLinks)
      .innerJoin(users, eq(users.id, careLinks.caregiverUserId))
      .where(
        and(
          eq(careLinks.subjectId, subjectId),
          eq(users.emailNormalized, emailNormalized),
          eq(careLinks.status, 'active'),
          isNull(careLinks.revokedAt),
        ),
      )
      .limit(1);
    if (activeLinkRows[0]) {
      throw AppError.conflict('Đã có liên kết chăm sóc đang hiệu lực cho email này.');
    }

    const pendingRows = await this.db
      .select({ id: invitations.id })
      .from(invitations)
      .where(
        and(
          eq(invitations.subjectId, subjectId),
          eq(invitations.emailNormalized, emailNormalized),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          gt(invitations.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (pendingRows[0]) {
      throw AppError.conflict('Đã có lời mời còn hiệu lực cho email này.');
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = sha256(token);
    const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);
    const rows = await this.db
      .insert(invitations)
      .values({
        subjectId,
        email: input.email.trim(),
        emailNormalized,
        tokenHash,
        permissions: dropUnusablePermissions(input.permissions),
        createdByUserId: user.id,
        expiresAt,
      })
      .returning();
    const row = rows[0];
    if (!row) throw new Error('Không tạo được lời mời.');
    await this.audit.record({
      actorUserId: user.id,
      actorKind: 'user',
      action: 'invitation.create',
      targetType: 'invitation',
      targetId: row.id,
      outcome: 'success',
      metadata: { subjectId, expiresInHours: input.expiresInHours },
    });
    const invitation = toInvitationSummary(row);
    const created: InvitationCreated = {
      invitation,
      token,
      acceptUrl: `${this.env.WEB_ORIGIN}/invite/${token}`,
    };
    return invitationCreatedSchema.parse(created);
  }

  async listInvitations(user: UserSummary, subjectId: string): Promise<InvitationList> {
    const access = await this.access.requireSubject(user.id, subjectId);
    this.assertOwner(access.role);
    const rows = await this.db
      .select()
      .from(invitations)
      .where(eq(invitations.subjectId, subjectId))
      .orderBy(desc(invitations.createdAt));
    return invitationListSchema.parse({ items: rows.map((row) => toInvitationSummary(row)) });
  }

  /**
   * Sửa quyền của lời mời đang chờ. Token và hạn giữ nguyên nên đường dẫn đã gửi vẫn dùng
   * được. Khóa dòng lời mời như lúc chấp nhận: hai việc trùng lúc thì chỉ một việc thắng.
   */
  async updateInvitation(
    user: UserSummary,
    subjectId: string,
    invitationId: string,
    input: UpdateInvitationInput,
  ): Promise<InvitationSummary> {
    const access = await this.access.requireSubject(user.id, subjectId);
    this.assertOwner(access.role);
    const next = dropUnusablePermissions(input.permissions);
    const result = await this.db.transaction(async (tx) => {
      const invitation = await this.lockInvitation(tx, subjectId, invitationId);
      this.assertPending(invitation, 'sửa quyền');

      const changes = permissionChanges(normalizeCarePermissions(invitation.permissions), next);
      if (!changes) return toInvitationSummary(invitation);
      const updated = await tx
        .update(invitations)
        .set({ permissions: next })
        .where(eq(invitations.id, invitationId))
        .returning();
      await this.audit.record(
        {
          actorUserId: user.id,
          actorKind: 'user',
          action: 'invitation.update',
          targetType: 'invitation',
          targetId: invitationId,
          outcome: 'success',
          metadata: { subjectId, changes },
        },
        tx,
      );
      return toInvitationSummary(updated[0]!);
    });
    return invitationSummarySchema.parse(result);
  }

  /**
   * Hủy lời mời gửi nhầm: đường dẫn mất hiệu lực ngay và có thể mời lại email đó.
   * Đã hủy rồi thì coi như xong (bấm hai lần, gửi lại sau mất mạng).
   */
  async cancelInvitation(
    user: UserSummary,
    subjectId: string,
    invitationId: string,
  ): Promise<void> {
    const access = await this.access.requireSubject(user.id, subjectId);
    this.assertOwner(access.role);
    await this.db.transaction(async (tx) => {
      const invitation = await this.lockInvitation(tx, subjectId, invitationId);
      if (invitation.revokedAt) return;
      this.assertPending(invitation, 'thu hồi quyền');
      await tx
        .update(invitations)
        .set({ revokedAt: new Date() })
        .where(eq(invitations.id, invitationId));
      await this.audit.record(
        {
          actorUserId: user.id,
          actorKind: 'user',
          action: 'invitation.cancel',
          targetType: 'invitation',
          targetId: invitationId,
          outcome: 'success',
          metadata: { subjectId },
        },
        tx,
      );
    });
  }

  /** Khóa dòng như lúc chấp nhận, để sửa/hủy và chấp nhận trùng lúc chỉ một việc thắng. */
  private async lockInvitation(
    tx: CareTx,
    subjectId: string,
    invitationId: string,
  ): Promise<InvitationRow> {
    const rows = await tx
      .select()
      .from(invitations)
      .where(and(eq(invitations.id, invitationId), eq(invitations.subjectId, subjectId)))
      .for('update')
      .limit(1);
    if (!rows[0]) throw AppError.notFound('Không tìm thấy lời mời.');
    return rows[0];
  }

  private assertPending(invitation: InvitationRow, instead: string): void {
    const status = invitationStatus(invitation, new Date());
    if (status === 'accepted') {
      throw AppError.conflict(
        `Người này đã chấp nhận lời mời. Hãy ${instead} ở mục “Người đang xem cùng”.`,
      );
    }
    if (status !== 'pending') {
      throw AppError.conflict('Lời mời đã hủy hoặc hết hạn nên không còn hiệu lực.');
    }
  }

  /** Preview công khai: không lộ email người được mời, không có dữ liệu sức khỏe. */
  async getPublicInvitation(token: string): Promise<PublicInvitation> {
    const rows = await this.db
      .select()
      .from(invitations)
      .where(eq(invitations.tokenHash, sha256(token)))
      .limit(1);
    const invitation = rows[0];
    if (!invitation) throw AppError.notFound('Lời mời không tồn tại.');
    const status = invitationStatus(invitation, new Date());
    if (status !== 'pending') throw AppError.notFound('Lời mời không còn hiệu lực.');

    const subjectRows = await this.db
      .select({ displayName: subjects.displayName })
      .from(subjects)
      .where(and(eq(subjects.id, invitation.subjectId), isNull(subjects.archivedAt)))
      .limit(1);
    const inviterRows = await this.db
      .select({ displayName: users.displayName })
      .from(users)
      .where(eq(users.id, invitation.createdByUserId))
      .limit(1);
    const subjectName = subjectRows[0]?.displayName;
    const inviterName = inviterRows[0]?.displayName;
    if (!subjectName || !inviterName) throw AppError.notFound('Lời mời không còn hiệu lực.');

    return publicInvitationSchema.parse({
      subjectName,
      inviterName,
      permissions: normalizeCarePermissions(invitation.permissions),
      expiresAt: invitation.expiresAt.toISOString(),
      status,
    });
  }

  /**
   * Chấp nhận lời mời: token dùng một lần, email tài khoản phải khớp.
   * Transaction đánh dấu lời mời, tạo care link active và ghi realtime event.
   */
  async acceptInvitation(
    user: UserSummary,
    token: string,
    input?: AcceptInvitationInput,
  ): Promise<CareLinkSummary> {
    const tokenHash = sha256(token);
    const result = await this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(invitations)
        .where(
          and(
            eq(invitations.tokenHash, tokenHash),
            isNull(invitations.acceptedAt),
            isNull(invitations.revokedAt),
            gt(invitations.expiresAt, new Date()),
          ),
        )
        .for('update')
        .limit(1);
      const invitation = rows[0];
      if (!invitation) throw AppError.notFound('Lời mời không tồn tại, đã hủy hoặc đã hết hạn.');
      if (invitation.emailNormalized !== normalizeEmail(user.email)) {
        throw AppError.forbidden('Tài khoản đăng nhập không khớp với email được mời.');
      }
      const permissions = normalizeCarePermissions(invitation.permissions);
      if (
        input?.expectedPermissions &&
        permissionChanges(normalizeCarePermissions(input.expectedPermissions), permissions)
      ) {
        throw AppError.conflict(
          'Người quản lý vừa đổi quyền trong lời mời này. Hãy xem lại quyền mới rồi đồng ý.',
        );
      }

      const subjectRows = await tx
        .select()
        .from(subjects)
        .where(and(eq(subjects.id, invitation.subjectId), isNull(subjects.archivedAt)))
        .limit(1);
      const subject = subjectRows[0];
      if (!subject) throw AppError.notFound('Hồ sơ không còn tồn tại.');
      if (subject.ownerUserId === user.id) {
        throw AppError.conflict('Người quản lý không thể tạo liên kết chăm sóc cho chính mình.');
      }

      const existingRows = await tx
        .select({ id: careLinks.id })
        .from(careLinks)
        .where(
          and(
            eq(careLinks.subjectId, invitation.subjectId),
            eq(careLinks.caregiverUserId, user.id),
            isNull(careLinks.revokedAt),
          ),
        )
        .limit(1);
      if (existingRows[0]) {
        throw AppError.conflict('Đã có liên kết chăm sóc cho hồ sơ này.');
      }

      const now = new Date();
      await tx
        .update(invitations)
        .set({ acceptedAt: now, acceptedByUserId: user.id })
        .where(eq(invitations.id, invitation.id));

      let link: CareLinkRow | undefined;
      try {
        const inserted = await tx
          .insert(careLinks)
          .values({
            subjectId: invitation.subjectId,
            caregiverUserId: user.id,
            invitedByUserId: invitation.createdByUserId,
            // Lời mời cũ có thể thiếu `canViewMeasurements`: chuẩn hóa khi tạo link
            // để mọi care link mới lưu đủ trường với mặc định `true`.
            permissions,
            status: 'active',
            sharedFrom: now,
            acceptedAt: now,
          })
          .returning();
        link = inserted[0];
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw AppError.conflict('Đã có liên kết chăm sóc cho hồ sơ này.');
        }
        throw error;
      }
      if (!link) throw new Error('Không tạo được liên kết chăm sóc.');

      await tx.insert(realtimeEvents).values({
        subjectId: invitation.subjectId,
        type: 'care.accepted',
        entityId: link.id,
        payload: { linkId: link.id, caregiverUserId: user.id },
      });
      await this.audit.record(
        {
          actorUserId: user.id,
          actorKind: 'user',
          action: 'invitation.accept',
          targetType: 'invitation',
          targetId: invitation.id,
          outcome: 'success',
          metadata: { subjectId: invitation.subjectId, careLinkId: link.id },
        },
        tx,
      );
      return toCareLinkSummary(link, user);
    });
    return careLinkSummarySchema.parse(result);
  }

  /** Danh sách liên kết (gồm active và revoked) cho chủ hồ sơ, kèm thông tin người chăm sóc. */
  async listCareLinks(user: UserSummary, subjectId: string) {
    const access = await this.access.requireSubject(user.id, subjectId);
    this.assertOwner(access.role);
    const rows = await this.db
      .select({ link: careLinks, user: users })
      .from(careLinks)
      .innerJoin(users, eq(users.id, careLinks.caregiverUserId))
      .where(eq(careLinks.subjectId, subjectId))
      .orderBy(careLinks.createdAt);
    return careLinkListSchema.parse({
      items: rows.map((row) => toCareLinkSummary(row.link, toUserSummary(row.user))),
    });
  }

  /** Đổi quyền tại chỗ (xem `LinkPermissionsService.apply`); hiệu lực ngay với mọi request. */
  async updateCareLink(
    user: UserSummary,
    subjectId: string,
    linkId: string,
    input: UpdateCareLinkInput,
  ): Promise<CareLinkSummary> {
    const access = await this.access.requireSubject(user.id, subjectId);
    this.assertOwner(access.role);
    const next = dropUnusablePermissions(input.permissions);
    const result = await this.db.transaction(async (tx) => {
      const link = await this.links.lockActive(tx, subjectId, { linkId });
      if (!link) throw AppError.notFound('Không tìm thấy liên kết chia sẻ đang hiệu lực.');
      const updated = await this.links.apply(tx, user.id, link, next);
      await this.requests.settle(tx, user.id, updated);
      const caregiver = await tx
        .select()
        .from(users)
        .where(eq(users.id, link.caregiverUserId))
        .limit(1);
      return toCareLinkSummary(updated, toUserSummary(caregiver[0]!));
    });
    return careLinkSummarySchema.parse(result);
  }

  /** Thu hồi: set revokedAt + realtime event; người bị thu hồi mất quyền ngay qua AccessService. */
  async revokeCareLink(user: UserSummary, subjectId: string, linkId: string): Promise<void> {
    const access = await this.access.requireSubject(user.id, subjectId);
    this.assertOwner(access.role);
    await this.db.transaction(async (tx) => {
      const now = new Date();
      const rows = await tx
        .update(careLinks)
        .set({ status: 'revoked', revokedAt: now })
        .where(
          and(
            eq(careLinks.id, linkId),
            eq(careLinks.subjectId, subjectId),
            isNull(careLinks.revokedAt),
          ),
        )
        .returning();
      const link = rows[0];
      if (!link) throw AppError.notFound('Không tìm thấy liên kết chia sẻ.');
      await tx.insert(realtimeEvents).values({
        subjectId,
        type: 'care.revoked',
        entityId: link.id,
        payload: { linkId: link.id, caregiverUserId: link.caregiverUserId },
      });
      await this.audit.record(
        {
          actorUserId: user.id,
          actorKind: 'user',
          action: 'care_link.revoke',
          targetType: 'care_link',
          targetId: link.id,
          outcome: 'success',
          metadata: { subjectId, caregiverUserId: link.caregiverUserId },
        },
        tx,
      );
    });
  }

  private assertOwner(role: SubjectRole): void {
    if (role !== 'owner') throw AppError.forbidden('Chỉ người quản lý được quản lý chia sẻ.');
  }
}
