import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_ALERT_ESCALATION_CONFIG,
  alertEscalationConfigSchema,
  type AlertEscalationConfig,
  type AlertPolicyPreview,
} from '@heart-iot/contracts/alert-policy';
import { Alert } from '../../components/Alert';
import { Button, ButtonLink } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import { getApiErrorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { fetchAlertPolicy, previewAlertPolicy, updateAlertPolicy } from './api';

const MAX_STEPS = 3;

function defaultConfig(): AlertEscalationConfig {
  return {
    enabled: DEFAULT_ALERT_ESCALATION_CONFIG.enabled,
    steps: DEFAULT_ALERT_ESCALATION_CONFIG.steps.map((step) => ({ ...step })),
  };
}

function validateDraft(config: AlertEscalationConfig): string | null {
  const parsed = alertEscalationConfigSchema.safeParse(config);
  if (parsed.success) return null;
  return parsed.error.issues[0]?.message ?? 'Cấu hình nhắc lại chưa hợp lệ.';
}

function configSignature(config: AlertEscalationConfig): string {
  return JSON.stringify({
    enabled: config.enabled,
    steps: config.steps.map((step) => step.afterMinutes),
  });
}

interface AlertPolicyPanelProps {
  subjectId: string;
  subjectName: string;
  isOwner: boolean;
}

/**
 * Tab "Nhắc lại cảnh báo" (`/app/alerts?view=policy`, V10a).
 *
 * - Chỉ chủ hồ sơ đọc/ghi; người thân thấy EmptyState quyền, không gọi API 403.
 * - Xem trước gửi cấu hình nháp đang chỉnh (không ghi DB) để thấy rõ các mốc,
 *   người nhận hiện tại và cảnh báo nếu chưa có người nhận.
 * - Khi bật nhắc lại, yêu cầu xem trước đúng bản đang chỉnh rồi mới Lưu.
 */
export function AlertPolicyPanel({ subjectId, subjectName, isOwner }: AlertPolicyPanelProps) {
  const queryClient = useQueryClient();

  const policy = useQuery({
    queryKey: queryKeys.alertPolicy(subjectId),
    queryFn: ({ signal }) => fetchAlertPolicy(subjectId, signal),
    enabled: isOwner,
    staleTime: 30_000,
  });

  const [draft, setDraft] = useState<AlertEscalationConfig>(defaultConfig);
  const [preview, setPreview] = useState<AlertPolicyPreview | null>(null);
  const [previewedSig, setPreviewedSig] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  // Đổi hồ sơ phải reset form/preview để không mang bản nháp của hồ sơ cũ.
  useEffect(() => {
    setDraft(defaultConfig());
    setPreview(null);
    setPreviewedSig(null);
    setSavedMessage(null);
  }, [subjectId]);

  useEffect(() => {
    if (!policy.data) return;
    setDraft({
      enabled: policy.data.config.enabled,
      steps: policy.data.config.steps.map((step) => ({ ...step })),
    });
  }, [policy.data]);

  const currentSig = configSignature(draft);
  const savedSig = policy.data ? configSignature(policy.data.config) : null;
  const isDirty = savedSig !== null && currentSig !== savedSig;
  const validation = validateDraft(draft);
  const needsPreviewBeforeSave = draft.enabled && previewedSig !== currentSig;

  const runPreview = useMutation({
    mutationFn: (config: AlertEscalationConfig) => previewAlertPolicy(subjectId, config),
    onSuccess: (data, variables) => {
      setPreview(data);
      setPreviewedSig(configSignature(variables));
    },
  });

  const save = useMutation({
    mutationFn: (config: AlertEscalationConfig) => updateAlertPolicy(subjectId, config),
    onSuccess: (data) => {
      setDraft({
        enabled: data.config.enabled,
        steps: data.config.steps.map((step) => ({ ...step })),
      });
      setSavedMessage(
        data.config.enabled
          ? `Đã lưu chính sách nhắc lại (phiên bản ${data.version}).`
          : `Đã tắt nhắc lại cảnh báo (phiên bản ${data.version}).`,
      );
      setPreview(null);
      setPreviewedSig(null);
      queryClient.setQueryData(queryKeys.alertPolicy(subjectId), data);
    },
  });

  if (!isOwner) {
    return (
      <EmptyState
        title="Chỉ chủ hồ sơ được sửa chính sách nhắc lại"
        headingLevel={2}
        description="Bạn đang xem hồ sơ này với vai trò người thân. Liên hệ chủ hồ sơ nếu cần bật hoặc chỉnh các mốc nhắc lại cảnh báo."
        action={<ButtonLink to="/app/alerts">← Về danh sách cảnh báo</ButtonLink>}
      />
    );
  }

  if (policy.isPending) {
    return <PageLoader label="Đang tải chính sách nhắc lại…" />;
  }

  if (policy.isError) {
    return (
      <ErrorState
        title="Không tải được chính sách nhắc lại"
        headingLevel={2}
        message={getApiErrorMessage(policy.error)}
        onRetry={() => void policy.refetch()}
      />
    );
  }

  const updateDraft = (next: AlertEscalationConfig) => {
    setDraft(next);
    setSavedMessage(null);
    save.reset();
    runPreview.reset();
  };

  const setStepMinutes = (index: number, raw: string) => {
    const parsed = raw === '' ? 0 : Number.parseInt(raw, 10);
    const nextSteps = draft.steps.map((step, i) =>
      i === index ? { afterMinutes: Number.isNaN(parsed) ? 0 : parsed } : step,
    );
    updateDraft({ ...draft, steps: nextSteps });
  };

  const addStep = () => {
    if (draft.steps.length >= MAX_STEPS) return;
    const last = draft.steps[draft.steps.length - 1]?.afterMinutes ?? 10;
    const nextMinutes = Math.min(24 * 60, Math.max(1, last + 10));
    updateDraft({ ...draft, steps: [...draft.steps, { afterMinutes: nextMinutes }] });
  };

  const removeStep = (index: number) => {
    if (draft.steps.length <= 1) return;
    updateDraft({
      ...draft,
      steps: draft.steps.filter((_step, i) => i !== index),
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (validation || needsPreviewBeforeSave || save.isPending) return;
    setSavedMessage(null);
    save.mutate(draft);
  };

  return (
    <section className="alert-policy" aria-labelledby="alert-policy-heading">
      <div className="alert-policy__head">
        <div>
          <h2 id="alert-policy-heading" className="alert-detail__section-title">
            Nhắc lại cảnh báo của {subjectName}
          </h2>
          <p className="alerts-page__lead">
            Khi cảnh báo ngã hoặc yêu cầu trợ giúp vẫn ở trạng thái <strong>Đang mở</strong> mà chưa
            có người xác nhận, hệ thống gửi nhắc lại theo các mốc bạn đặt. Không áp dụng giờ yên
            tĩnh cho cảnh báo khẩn; chỉ xử lý cảnh báo đã mở, không leo thang nghi ngờ chưa xác
            nhận.
          </p>
        </div>
        <StatusPill tone={policy.data.config.enabled ? 'success' : 'neutral'}>
          {policy.data.config.enabled ? 'Đang bật' : 'Đang tắt'}
        </StatusPill>
      </div>

      {policy.data.updatedAt ? (
        <p className="alert-policy__meta">
          Phiên bản đang áp dụng: v{policy.data.version} · cập nhật{' '}
          {formatDateTime(policy.data.updatedAt)}
        </p>
      ) : (
        <p className="alert-policy__meta">
          Đang dùng mặc định tắt (gợi ý 10 / 20 / 30 phút). Hãy xem trước rồi lưu để áp dụng.
        </p>
      )}

      <form className="alert-policy__form" onSubmit={handleSubmit} noValidate>
        <label className="alert-policy__toggle">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => updateDraft({ ...draft, enabled: event.target.checked })}
          />
          <span>Bật nhắc lại khi cảnh báo chưa được xác nhận</span>
        </label>

        <fieldset className="alert-policy__steps">
          <legend className="field__label">Các mốc nhắc lại (tối đa {MAX_STEPS} bậc)</legend>
          <p className="field__hint">
            Nhập số phút tăng dần tính từ lúc cảnh báo mở (1–1440 phút). Khi có người xác nhận hoặc
            đóng cảnh báo, các nhắc lại tiếp theo sẽ tự dừng.
          </p>
          <ol className="alert-policy__step-list">
            {draft.steps.map((step, index) => (
              <li key={index} className="alert-policy__step">
                <label className="alert-policy__step-label" htmlFor={`escalation-step-${index}`}>
                  Bậc {index + 1}: sau (phút)
                </label>
                <input
                  id={`escalation-step-${index}`}
                  className="field__input alert-policy__step-input"
                  type="number"
                  min={1}
                  max={1440}
                  value={step.afterMinutes === 0 ? '' : step.afterMinutes}
                  onChange={(event) => setStepMinutes(index, event.target.value)}
                />
                <Button
                  variant="subtle"
                  size="sm"
                  disabled={draft.steps.length <= 1}
                  onClick={() => removeStep(index)}
                  aria-label={`Xoá bậc ${index + 1}`}
                >
                  Xoá bậc
                </Button>
              </li>
            ))}
          </ol>
          <div>
            <Button
              variant="secondary"
              size="sm"
              disabled={draft.steps.length >= MAX_STEPS}
              onClick={addStep}
            >
              Thêm bậc nhắc lại
            </Button>
          </div>
        </fieldset>

        {validation ? (
          <p className="field__error" role="alert">
            {validation}
          </p>
        ) : null}

        {save.isError ? (
          <Alert tone="error" title="Chưa lưu được chính sách">
            {getApiErrorMessage(save.error, 'Không lưu được chính sách nhắc lại.')}
          </Alert>
        ) : null}

        {savedMessage ? (
          <Alert tone="success" title="Đã cập nhật chính sách" announce="status">
            {savedMessage}
          </Alert>
        ) : null}

        <div className="alert-policy__actions">
          <Button
            type="button"
            variant="secondary"
            disabled={runPreview.isPending || Boolean(validation)}
            onClick={() => runPreview.mutate(draft)}
          >
            {runPreview.isPending ? 'Đang tạo bản xem trước…' : 'Xem trước chính sách'}
          </Button>
          <Button
            type="submit"
            disabled={save.isPending || Boolean(validation) || needsPreviewBeforeSave}
          >
            {save.isPending ? 'Đang lưu…' : 'Lưu chính sách'}
          </Button>
        </div>

        {needsPreviewBeforeSave ? (
          <p className="field__hint">
            Hãy bấm <strong>Xem trước chính sách</strong> để kiểm tra mốc thời gian và danh sách
            người nhận trước khi bật/lưu.
          </p>
        ) : null}

        {runPreview.isError ? (
          <Alert tone="error" title="Chưa tạo được bản xem trước">
            {getApiErrorMessage(runPreview.error, 'Không thể xem trước chính sách.')}
          </Alert>
        ) : null}

        {preview ? (
          <div
            className="alert-policy__preview"
            role="region"
            aria-label="Xem trước chính sách nhắc lại"
          >
            <div className="alert-policy__preview-head">
              <h3 className="alert-policy__preview-title">Bản xem trước</h3>
              {isDirty ? <StatusPill tone="sand">Chưa lưu</StatusPill> : null}
            </div>

            {preview.warnings.length > 0 ? (
              <Alert tone="warning" title="Lưu ý trước khi áp dụng">
                <ul>
                  {preview.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </Alert>
            ) : null}

            <div className="alert-policy__preview-block">
              <p className="alert-policy__preview-label">Các mốc nhắc lại</p>
              <ol className="alert-policy__preview-list">
                {preview.steps.map((step) => (
                  <li key={step.level}>
                    <strong>Bậc {step.level}</strong> (sau {step.afterMinutes} phút): {step.note}
                  </li>
                ))}
              </ol>
            </div>

            <div className="alert-policy__preview-block">
              <p className="alert-policy__preview-label">
                Người sẽ nhận nhắc lại tại thời điểm này ({preview.recipientCount})
              </p>
              {preview.recipients.length === 0 ? (
                <p className="alerts-row__hint">
                  Hiện chưa có người nhận hợp lệ nào. Hãy kiểm tra phần{' '}
                  <Link to={`/app/subjects/${subjectId}/share`}>Chia sẻ quyền</Link>.
                </p>
              ) : (
                <ul className="alert-policy__preview-list">
                  {preview.recipients.map((recipient) => (
                    <li key={recipient.userId}>{recipient.displayName}</li>
                  ))}
                </ul>
              )}
            </div>

            <p className="alert-policy__preview-disclaimer">{preview.disclaimer}</p>
          </div>
        ) : null}
      </form>

      <p className="alert-policy__footer">
        Muốn nhận thông báo ngoài tab ứng dụng khi có cảnh báo?{' '}
        <Link to="/app/settings#notifications">Cài đặt thông báo trình duyệt (Web Push) →</Link>
      </p>
    </section>
  );
}
