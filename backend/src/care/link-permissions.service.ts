import { Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { normalizeCarePermissions, type ResolvedCarePermissions } from '@heart-iot/contracts';
import { AuditService } from '../access/audit.service';
import type { AppDb } from '../database/database';
import { careLinks, realtimeEvents, type CareLinkRow } from '../database/schema';
import { PERMISSIONS_CHANGED_EVENT } from '../realtime/realtime-events';

export type CareTx = Parameters<Parameters<AppDb['transaction']>[0]>[0];

/** Các quyền khác nhau, dạng ghi audit; null khi hai bộ giống hệt. */
export function permissionChanges(
  previous: ResolvedCarePermissions,
  next: ResolvedCarePermissions,
): Record<string, { from: unknown; to: unknown }> | null {
  const changed = (Object.keys(next) as Array<keyof ResolvedCarePermissions>).filter(
    (key) => previous[key] !== next[key],
  );
  if (changed.length === 0) return null;
  return Object.fromEntries(
    changed.map((key) => [key, { from: previous[key], to: next[key] }]),
  );
}

/** Đường ghi duy nhất cho quyền của liên kết đang hiệu lực: sửa tay hay duyệt yêu cầu. */
@Injectable()
export class LinkPermissionsService {
  constructor(private readonly audit: AuditService) {}

  /** Khóa liên kết trước mọi bảng khác để các luồng sửa/duyệt/xin quyền xếp hàng. */
  async lockActive(
    tx: CareTx,
    subjectId: string,
    by: { linkId: string } | { caregiverUserId: string },
  ): Promise<CareLinkRow | null> {
    const rows = await tx
      .select()
      .from(careLinks)
      .where(
        and(
          eq(careLinks.subjectId, subjectId),
          'linkId' in by
            ? eq(careLinks.id, by.linkId)
            : eq(careLinks.caregiverUserId, by.caregiverUserId),
          eq(careLinks.status, 'active'),
          isNull(careLinks.revokedAt),
        ),
      )
      .for('update')
      .limit(1);
    return rows[0] ?? null;
  }

  /**
   * Giữ nguyên `sharedFrom` nên người thân không mất lịch sử đang xem, và tăng
   * `historyDays` cũng không mở dữ liệu trước mốc chia sẻ. Event báo các màn hình đang
   * mở tải lại hồ sơ; payload không nêu ai hay quyền gì vì stream dùng chung cho hồ sơ.
   */
  async apply(
    tx: CareTx,
    actorUserId: string,
    link: CareLinkRow,
    next: ResolvedCarePermissions,
  ): Promise<CareLinkRow> {
    const changes = permissionChanges(normalizeCarePermissions(link.permissions), next);
    if (!changes) return link;
    const updated = await tx
      .update(careLinks)
      .set({ permissions: next })
      .where(eq(careLinks.id, link.id))
      .returning();
    await tx.insert(realtimeEvents).values({
      subjectId: link.subjectId,
      type: PERMISSIONS_CHANGED_EVENT,
      entityId: link.id,
      payload: {},
    });
    await this.audit.record(
      {
        actorUserId,
        actorKind: 'user',
        action: 'care_link.update',
        targetType: 'care_link',
        targetId: link.id,
        outcome: 'success',
        metadata: {
          subjectId: link.subjectId,
          caregiverUserId: link.caregiverUserId,
          changes,
        },
      },
      tx,
    );
    return updated[0]!;
  }
}
