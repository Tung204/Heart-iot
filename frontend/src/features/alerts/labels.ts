import {
  isActiveIncidentState,
  isAwaitingIncidentState,
  type IncidentState,
  type IncidentType,
} from '@heart-iot/contracts';
import type { IncidentEventType } from '@heart-iot/contracts/telemetry';
import type { AlertActionView } from '@heart-iot/contracts/incidents';
import { formatDateTime } from '../../lib/format';

/** Nhãn tiếng Việt cho state machine — màu/icon chỉ hỗ trợ, chữ là tín hiệu chính. */
export const ALERT_STATE_LABELS: Record<IncidentState, string> = {
  suspected: 'Đang kiểm tra',
  open: 'Chưa ai nhận',
  acknowledged: 'Có người hỗ trợ',
  resolved: 'Đã xong',
  cancelled: 'Người đeo báo ổn',
  unconfirmed: 'Mất liên lạc',
};

export const ALERT_TYPE_LABELS: Record<IncidentType, string> = {
  fall: 'Nghi ngã',
  sos: 'Bấm SOS',
};

export const INCIDENT_EVENT_LABELS: Record<IncidentEventType, string> = {
  'fall.candidate': 'Vòng đeo thấy dấu hiệu ngã',
  'fall.cancelled': 'Vòng đeo báo không phải ngã',
  'fall.confirmed': 'Vòng đeo báo nghi ngã',
  'user.cancel_requested': 'Người đeo báo ổn',
  'sos.confirmed': 'Người đeo bấm SOS',
};

/** Còn cần người để ý: có thể nhận hỗ trợ hoặc đóng. */
export const isActionableState = isActiveIncidentState;
/** Chưa ai nhận hỗ trợ. */
export const isAwaitingState = isAwaitingIncidentState;

/** Cảnh báo mức cao = chưa ai nhận, hoặc loại SOS. */
export function isHighSeverity(alert: { state: IncidentState; type: IncidentType }): boolean {
  return alert.type === 'sos' || isAwaitingState(alert.state);
}

/** Việc cần làm ngay, nói đúng điều hệ thống biết. Không nói "đã ngã" khi chỉ mới nghi. */
export function alertGuidance(state: IncidentState): string | null {
  if (state === 'unconfirmed') {
    return 'Vòng đeo nghi có ngã rồi mất liên lạc. Hãy gọi kiểm tra ngay.';
  }
  if (state === 'open') return 'Chưa ai nhận. Hãy gọi kiểm tra ngay.';
  return null;
}

/** Màu của nhãn trạng thái; dùng chung cho danh sách, chi tiết và trang Sức khỏe. */
export function alertStateTone(state: IncidentState): 'brick' | 'teal' | 'neutral' {
  if (isAwaitingState(state)) return 'brick';
  return state === 'acknowledged' ? 'teal' : 'neutral';
}

export function describeAlertAction(action: AlertActionView): string {
  const who = action.actor?.displayName ?? 'Một người';
  const what = action.action === 'acknowledge' ? 'nhận hỗ trợ' : 'đóng cảnh báo';
  const at = action.createdAt ? ` lúc ${formatDateTime(action.createdAt)}` : '';
  if (action.outcome === 'conflict') return `${who} định ${what}${at}, nhưng cảnh báo đã đổi trước đó`;
  if (action.outcome === 'forbidden') return `${who} không có quyền ${what}${at}`;
  return `${who} ${what}${at}`;
}
