import type { AssignmentRow } from '../database/schema';

/**
 * Lý do cách ly một sự kiện incident (docs/03, docs/04, docs/08 T-03).
 *
 * - `missing_measured_at`: thiết bị chưa đồng bộ giờ (`clock_status=unsynced`,
 *   `measured_at=null`) **và** không có bằng chứng nào khác cho biết ai đang đeo.
 * - `clock_skew_future`: `measured_at` vượt hiện tại quá `MAX_CLOCK_SKEW_SECONDS`
 *   và cũng không xác định được người đeo bằng cách khác.
 * - `before_first_assignment`: sự kiện xảy ra trước assignment đầu tiên.
 * - `outside_assignment`: sự kiện rơi vào khoảng thiết bị chưa được gán.
 * - `assignment_mismatch`: incident đã lưu thuộc hồ sơ khác với assignment mà
 *   thời điểm đo chỉ ra; không cho sự kiện mới ghi chéo chủ.
 */
export type EventQuarantineReason =
  | 'missing_measured_at'
  | 'clock_skew_future'
  | 'before_first_assignment'
  | 'outside_assignment'
  | 'assignment_mismatch';

export type EventAssignmentResolution =
  | {
      kind: 'assigned';
      assignment: AssignmentRow;
      /** `measured_at` không dùng được; mốc phát hiện phải lấy theo giờ máy chủ nhận. */
      timeEstimated: boolean;
    }
  | { kind: 'quarantined'; reason: EventQuarantineReason };

/**
 * Chọn assignment cho sự kiện incident theo `measured_at` (docs/03: "dữ liệu
 * được gán bằng lịch sử assignment tại thời điểm xảy ra; không chắc thời gian
 * thì cách ly"), không dùng assignment đang mở làm mặc định.
 *
 * Giờ đo thiếu hoặc sai không được làm mất một cuộc gọi SOS (docs/03 "không âm
 * thầm bỏ cảnh báo"). Khi đó chỉ gán nếu **chắc** ai đang đeo:
 * - thiết bị mới thuộc đúng một hồ sơ từ trước tới nay; hoặc
 * - lần khởi động này (`boot_id`) đã gửi số đo **có giờ đúng** trong lần gán đang
 *   mở và không có ở lần gán nào khác (`bootAssignmentIds`).
 * Không chắc thì vẫn cách ly: báo nhầm nhà còn nguy hiểm hơn.
 *
 * `assignments` phải sắp xếp tăng dần theo `startedAt` (caller đã order).
 * Khoảng assignment là nửa mở `[startedAt, endedAt)`; không nới dung sai ở
 * biên vì mốc đo sát biên chuyển chủ chưa đủ chắc chắn — cách ly an toàn hơn.
 * Dung sai `clockSkewMs` chỉ áp cho hướng tương lai.
 */
export function resolveAssignmentForEventTime(input: {
  assignments: AssignmentRow[];
  measuredAt: Date | null;
  receivedAt: Date;
  clockSkewMs: number;
  /** Các assignment đã có telemetry có giờ đúng, cùng `boot_id` với sự kiện này. */
  bootAssignmentIds?: readonly string[];
}): EventAssignmentResolution {
  const { assignments, measuredAt, receivedAt, clockSkewMs, bootAssignmentIds = [] } = input;
  if (measuredAt === null || measuredAt.getTime() > receivedAt.getTime() + clockSkewMs) {
    const wearer = currentWearerAssignment(assignments, bootAssignmentIds);
    if (wearer) return { kind: 'assigned', assignment: wearer, timeEstimated: true };
    return {
      kind: 'quarantined',
      reason: measuredAt === null ? 'missing_measured_at' : 'clock_skew_future',
    };
  }

  const time = measuredAt.getTime();
  const covered = assignments.find(
    (assignment) =>
      time >= assignment.startedAt.getTime() &&
      (assignment.endedAt === null || time < assignment.endedAt.getTime()),
  );
  if (covered) return { kind: 'assigned', assignment: covered, timeEstimated: false };

  const first = assignments[0];
  if (!first || time < first.startedAt.getTime()) {
    return { kind: 'quarantined', reason: 'before_first_assignment' };
  }
  return { kind: 'quarantined', reason: 'outside_assignment' };
}

/** Lần gán đang mở, chỉ khi chắc chắn sự kiện thuộc về người đang đeo. */
function currentWearerAssignment(
  assignments: AssignmentRow[],
  bootAssignmentIds: readonly string[],
): AssignmentRow | null {
  const open = assignments.find((assignment) => assignment.endedAt === null);
  if (!open) return null;
  if (assignments.every((assignment) => assignment.subjectId === open.subjectId)) return open;
  return bootAssignmentIds.length > 0 && bootAssignmentIds.every((id) => id === open.id)
    ? open
    : null;
}
