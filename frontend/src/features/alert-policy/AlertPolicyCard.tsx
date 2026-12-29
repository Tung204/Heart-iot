import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  alertEscalationConfigSchema,
  alertPolicyPreviewSchema,
  alertPolicyViewSchema,
  type AlertEscalationConfig,
} from '@heart-iot/contracts/alert-policy';
import { Button } from '../../components/Button';
import { apiRequest, getApiErrorMessage, parseResponse } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import './alert-policy.css';

/**
 * "Nếu chưa ai nhận": báo lại cho mọi người khi cảnh báo bị bỏ quên (FR-12).
 * Chỉ chủ hồ sơ thấy và đổi. Máy chủ quyết định người nhận và kiểm lại quyền lúc gửi.
 */
export function AlertPolicyCard({ subjectId }: { subjectId: string }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<number[] | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);

  const policy = useQuery({
    queryKey: queryKeys.alertPolicy(subjectId),
    queryFn: async ({ signal }) => {
      const [view, preview] = await Promise.all([
        apiRequest<unknown>(`/subjects/${subjectId}/alert-policy`, { signal }),
        apiRequest<unknown>(`/subjects/${subjectId}/alert-policy/previews`, { method: 'POST', signal }),
      ]);
      return {
        view: parseResponse(alertPolicyViewSchema, view),
        recipients: parseResponse(alertPolicyPreviewSchema, preview).recipients,
      };
    },
    staleTime: 30_000,
  });

  const save = useMutation({
    mutationFn: (config: AlertEscalationConfig) =>
      apiRequest<unknown>(`/subjects/${subjectId}/alert-policy`, { method: 'PUT', body: config }),
    onSuccess: async () => {
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.alertPolicy(subjectId) });
    },
  });

  if (policy.isPending) return null;
  if (policy.isError) {
    return (
      <section className="panel" aria-labelledby="alert-policy-heading">
        <h2 id="alert-policy-heading" className="panel__title">Nếu chưa ai nhận</h2>
        <p className="panel__note" role="alert">{getApiErrorMessage(policy.error)}</p>
        <Button variant="secondary" size="sm" onClick={() => void policy.refetch()}>Thử lại</Button>
      </section>
    );
  }

  const { config } = policy.data.view;
  const minutes = config.steps.map((step) => step.afterMinutes);
  const names = policy.data.recipients.map((person) => person.displayName);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = alertEscalationConfigSchema.safeParse({
      enabled: config.enabled,
      steps: (draft ?? minutes).map((afterMinutes) => ({ afterMinutes })),
    });
    if (!parsed.success) {
      setInvalid('Mỗi lần phải từ 1 phút trở lên và muộn hơn lần trước.');
      return;
    }
    setInvalid(null);
    save.mutate(parsed.data);
  };

  return (
    <section className="panel alert-policy" aria-labelledby="alert-policy-heading">
      <h2 id="alert-policy-heading" className="panel__title">Nếu chưa ai nhận</h2>
      <label className="switch">
        <input
          type="checkbox"
          role="switch"
          checked={save.isPending && save.variables ? save.variables.enabled : config.enabled}
          disabled={save.isPending}
          onChange={(event) => save.mutate({ ...config, enabled: event.target.checked })}
        />
        Tự báo lại cho mọi người
      </label>

      {draft ? (
        <form className="alert-policy__form" onSubmit={submit} noValidate>
          <fieldset className="alert-policy__steps">
            <legend className="visually-hidden">Báo lại sau bao nhiêu phút</legend>
            {draft.map((value, index) => (
              <label key={index} className="field">
                <span className="field__hint">Lần {index + 1} (phút)</span>
                <input
                  className="field__input"
                  type="number"
                  min={1}
                  max={1440}
                  value={Number.isNaN(value) ? '' : value}
                  onChange={(event) =>
                    setDraft(draft.map((old, i) => (i === index ? event.target.valueAsNumber : old)))
                  }
                />
              </label>
            ))}
          </fieldset>
          {invalid ? <p className="field__error" role="alert">{invalid}</p> : null}
          <div className="alert-policy__actions">
            <Button type="submit" size="sm" disabled={save.isPending}>Lưu</Button>
            <Button variant="subtle" size="sm" disabled={save.isPending} onClick={() => { setDraft(null); setInvalid(null); }}>
              Hủy
            </Button>
          </div>
        </form>
      ) : config.enabled ? (
        <>
          <ol className="alert-policy__line" aria-label="Các lần báo lại">
            {minutes.map((value) => (
              <li key={value}><strong>{value}</strong> phút</li>
            ))}
          </ol>
          <p className="panel__note">
            {names.length > 0 ? `Gửi tới ${names.join(', ')}.` : 'Chưa có ai để gửi.'} Chỉ báo trong ứng dụng, không gọi điện.
          </p>
          <button type="button" className="panel__link alert-policy__edit" onClick={() => setDraft(minutes)}>
            Đổi thời gian
          </button>
        </>
      ) : (
        <p className="panel__note">Đang tắt. Bật để không bỏ sót cảnh báo.</p>
      )}
      {save.isError ? <p className="field__error" role="alert">{getApiErrorMessage(save.error)}</p> : null}
    </section>
  );
}
