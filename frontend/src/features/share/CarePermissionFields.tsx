import { useState } from 'react';
import { DEFAULT_CARE_PERMISSIONS, type ResolvedCarePermissions } from '@heart-iot/contracts';

interface CarePermissionFieldsProps {
  /** Tiền tố id: form mời và form sửa quyền có thể cùng mở. */
  idPrefix: string;
  legend: string;
  /** Cách gọi người nhận quyền trong câu hướng dẫn. */
  person: string;
  value: ResolvedCarePermissions;
  onChange: (value: ResolvedCarePermissions) => void;
  historyHint: string;
  historyDaysError?: string;
}

/** Ba vai trò thường gặp; quyền lẻ nằm trong “Chọn từng quyền”. */
const ROLES: Array<{ name: string; does: string; permissions: ResolvedCarePermissions }> = [
  {
    name: 'Cùng chăm sóc',
    does: 'Xem số đo 30 ngày, nhận cảnh báo và báo cả nhà là mình đang lo.',
    permissions: DEFAULT_CARE_PERMISSIONS,
  },
  {
    name: 'Chăm sóc chính',
    does: 'Như trên, thêm đóng cảnh báo và hỏi trợ lý.',
    permissions: { ...DEFAULT_CARE_PERMISSIONS, canResolve: true, canViewAi: true },
  },
  {
    name: 'Chỉ khi khẩn cấp',
    does: 'Không xem số đo, chỉ nhận cảnh báo ngã và SOS.',
    permissions: { ...DEFAULT_CARE_PERMISSIONS, canViewMeasurements: false, canViewAi: false },
  },
];
const same = (a: ResolvedCarePermissions, b: ResolvedCarePermissions) =>
  (Object.keys(b) as Array<keyof ResolvedCarePermissions>).every((key) => a[key] === b[key]);

/**
 * Bộ ô chọn quyền dùng chung cho lời mời và sửa quyền: chọn vai trò trước, quyền lẻ gập lại.
 * Tắt quyền gốc thì tắt luôn quyền phụ thuộc: trợ lý đọc từ số đo, còn xác nhận và
 * đóng cảnh báo cần nhận cảnh báo trước.
 */
export function CarePermissionFields({
  idPrefix,
  legend,
  person,
  value,
  onChange,
  historyHint,
  historyDaysError,
}: CarePermissionFieldsProps) {
  const { canViewMeasurements, canReceiveAlerts } = value;
  const set = (patch: Partial<ResolvedCarePermissions>) => onChange({ ...value, ...patch });
  const historyHintId = `${idPrefix}-history-days-hint`;
  const historyErrorId = `${idPrefix}-history-days-error`;
  const role = ROLES.find((item) => same(value, item.permissions));
  // Quyền đang có không khớp vai trò nào thì mở sẵn để thấy đang cấp những gì.
  const [detailsOpen, setDetailsOpen] = useState(role === undefined);

  return (
    <fieldset className="share-roles">
      <legend className="field__label">{legend}</legend>
      {ROLES.map((item) => (
        <label key={item.name} className="share-role">
          <input
            type="radio"
            name={`${idPrefix}-role`}
            checked={role === item}
            onChange={() => onChange(item.permissions)}
          />
          <strong>{item.name}</strong>
          <span>{item.does}</span>
        </label>
      ))}
      <details
        className="share-custom"
        open={detailsOpen || Boolean(historyDaysError)}
        onToggle={(event) => setDetailsOpen(event.currentTarget.open)}
      >
        <summary>Chọn từng quyền</summary>
        <div className="share-perms">
      <div className="share-perms__group">
        <h4 className="share-perms__title">Số đo</h4>
        <label className="share-check">
          <input
            type="checkbox"
            checked={canViewMeasurements}
            aria-describedby={`${idPrefix}-measurements-hint`}
            onChange={(event) =>
              set(
                event.target.checked
                  ? { canViewMeasurements: true }
                  : { canViewMeasurements: false, canViewAi: false },
              )
            }
          />
          Xem số đo
        </label>
        <p id={`${idPrefix}-measurements-hint`} className="field__hint">
          Tắt thì {person} không thấy nhịp tim, bước chân.
        </p>
        <div className="field">
          <label className="field__label" htmlFor={`${idPrefix}-history-days`}>
            Xem được mấy ngày gần nhất
          </label>
          <input
            id={`${idPrefix}-history-days`}
            className={`field__input${historyDaysError ? ' field__input--error' : ''}`}
            type="number"
            min={1}
            max={3650}
            value={value.historyDays}
            disabled={!canViewMeasurements}
            aria-invalid={historyDaysError ? true : undefined}
            aria-describedby={
              historyDaysError ? `${historyHintId} ${historyErrorId}` : historyHintId
            }
            onChange={(event) => set({ historyDays: Number(event.target.value) })}
          />
          <p id={historyHintId} className="field__hint">
            {canViewMeasurements
              ? historyHint
              : 'Cần bật xem số đo.'}
          </p>
          {historyDaysError ? (
            <p id={historyErrorId} className="field__error" role="alert">
              {historyDaysError}
            </p>
          ) : null}
        </div>
        <label className="share-check">
          <input
            type="checkbox"
            checked={value.canViewAi}
            disabled={!canViewMeasurements}
            onChange={(event) => set({ canViewAi: event.target.checked })}
          />
          Hỏi trợ lý
          {!canViewMeasurements ? (
            <span className="field__hint"> (cần bật quyền xem số đo)</span>
          ) : null}
        </label>
      </div>

      <div className="share-perms__group">
        <h4 className="share-perms__title">Cảnh báo</h4>
        <label className="share-check">
          <input
            type="checkbox"
            checked={canReceiveAlerts}
            onChange={(event) =>
              set(
                event.target.checked
                  ? { canReceiveAlerts: true }
                  : { canReceiveAlerts: false, canAcknowledge: false, canResolve: false },
              )
            }
          />
          Nhận cảnh báo
        </label>
        <label className="share-check">
          <input
            type="checkbox"
            checked={value.canAcknowledge}
            disabled={!canReceiveAlerts}
            onChange={(event) => set({ canAcknowledge: event.target.checked })}
          />
          Nhận hỗ trợ
        </label>
        <label className="share-check">
          <input
            type="checkbox"
            checked={value.canResolve}
            disabled={!canReceiveAlerts}
            onChange={(event) => set({ canResolve: event.target.checked })}
          />
          Đóng cảnh báo
        </label>
        <p className="field__hint">
          {canReceiveAlerts
            ? 'Nhận hỗ trợ: báo cả nhà biết đang có người lo.'
            : 'Tắt thì không được báo khi có ngã hoặc SOS.'}
        </p>
      </div>
        </div>
      </details>
    </fieldset>
  );
}
