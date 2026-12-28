import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_CARE_DIGEST_RULE_CONFIG,
  DEFAULT_CARE_DIGEST_WEEKLY_RULE_CONFIG,
  DEFAULT_INACTIVITY_RULE_CONFIG,
  type CareDigestRuleConfig,
  type CareDigestWeeklyRuleConfig,
  type CareRuleKind,
  type CareRulePreview,
  type CareRuleView,
  type InactivityRuleConfig,
} from '@heart-iot/contracts/care-rules';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/ErrorState';
import { TextField } from '../../components/Field';
import { PageLoader } from '../../components/PageLoader';
import { StatusPill } from '../../components/StatusPill';
import { getApiErrorMessage } from '../../lib/api';
import { formatDayKey } from '../../lib/format';
import { queryKeys } from '../../lib/query';
import { fetchCareRule, previewCareRule, updateCareRule } from './api';

const WEEKDAYS = [
  { value: 1, label: 'T2' },
  { value: 2, label: 'T3' },
  { value: 3, label: 'T4' },
  { value: 4, label: 'T5' },
  { value: 5, label: 'T6' },
  { value: 6, label: 'T7' },
  { value: 7, label: 'CN' },
] as const;

const WEEKDAY_NAMES = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];

const RULE_COPY: Record<CareRuleKind, { title: string; description: string; toggle: string }> = {
  inactivity: {
    title: 'Nhắc vận động',
    description:
      'Nhắc khi người thân đi lại quá ít trong khung giờ này.',
    toggle: 'Bật nhắc vận động',
  },
  care_digest: {
    title: 'Bản tin cuối ngày',
    description:
      'Mỗi tối tóm tắt: việc đã làm, nhịp tim, bước chân.',
    toggle: 'Bật bản tin cuối ngày',
  },
  care_digest_weekly: {
    title: 'Bản tin cuối tuần',
    description:
      'Mỗi tuần một lần, tóm tắt 7 ngày.',
    toggle: 'Bật bản tin cuối tuần',
  },
};

function minutes(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

function emptyInactivity(): InactivityRuleConfig {
  return {
    ...DEFAULT_INACTIVITY_RULE_CONFIG,
    weekdays: [...DEFAULT_INACTIVITY_RULE_CONFIG.weekdays],
  };
}

function PreviewList({ preview }: { preview: CareRulePreview }) {
  // Bản tin tuần chỉ có một ngày gửi: liệt kê sáu ngày "không gửi" chỉ gây rối.
  const days =
    preview.kind === 'care_digest_weekly' ? preview.days.filter((day) => day.applies) : preview.days;
  return (
    <div className="care-rule-preview" role="region" aria-label="Lịch kiểm tra 7 ngày tới">
      <p className="care-rule-preview__disclaimer">{preview.disclaimer}</p>
      <p className="care-rule-preview__summary">
        {preview.days.find((day) => day.applies)?.note ?? preview.days[0]?.note}
      </p>
      <ul className="care-rule-preview__list">
        {days.map((day) => (
          <li key={`${day.date}-${day.time}`} className="care-rule-preview__day">
            <span className="care-rule-preview__date">{formatDayKey(day.date)}</span>
            <span className="care-rule-preview__time">{day.time}</span>
            <span className="care-rule-preview__spacer" aria-hidden="true" />
            <StatusPill tone={day.applies ? 'success' : 'neutral'}>
              {!day.applies
                ? 'Không áp dụng'
                : preview.kind === 'inactivity'
                  ? 'Sẽ kiểm tra'
                  : 'Sẽ gửi'}
            </StatusPill>
            {!day.applies ? <p className="care-rule-preview__note">{day.note}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Thẻ cấu hình một quy tắc. Chỉ render trong trang của chủ hồ sơ.
 * Preview luôn dùng cấu hình **đã lưu** trên server, không gửi form chưa lưu.
 */
function CareRuleCard({ subjectId, kind }: { subjectId: string; kind: CareRuleKind }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.careRule(subjectId, kind),
    queryFn: ({ signal }) => fetchCareRule(subjectId, kind, signal),
    staleTime: 30_000,
  });

  const [inactivity, setInactivity] = useState<InactivityRuleConfig>(emptyInactivity);
  const [digest, setDigest] = useState<CareDigestRuleConfig>({
    ...DEFAULT_CARE_DIGEST_RULE_CONFIG,
  });
  const [weekly, setWeekly] = useState<CareDigestWeeklyRuleConfig>({
    ...DEFAULT_CARE_DIGEST_WEEKLY_RULE_CONFIG,
  });
  const [preview, setPreview] = useState<CareRulePreview | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const showSaved = (view: CareRuleView) => {
    if (view.kind === 'inactivity') setInactivity(view.config);
    else if (view.kind === 'care_digest') setDigest(view.config);
    else setWeekly(view.config);
  };

  useEffect(() => {
    if (query.data) showSaved(query.data);
  }, [query.data]);

  const config = { inactivity, care_digest: digest, care_digest_weekly: weekly }[kind];

  const save = useMutation({
    mutationFn: () => updateCareRule(subjectId, kind, config),
    onSuccess: (data) => {
      showSaved(data);
      setPreview(null);
      setSavedMessage('Đã lưu.');
      void queryClient.invalidateQueries({ queryKey: queryKeys.careRulesAll(subjectId) });
    },
  });

  const runPreview = useMutation({
    mutationFn: () => previewCareRule(subjectId, kind),
    onSuccess: (data) => setPreview(data),
  });

  const validation =
    kind === 'inactivity'
      ? !inactivity.enabled
        ? null
        : inactivity.weekdays.length === 0
          ? 'Chọn ít nhất một ngày trong tuần.'
          : minutes(inactivity.windowStart) >= minutes(inactivity.windowEnd)
            ? 'Giờ kết thúc phải sau giờ bắt đầu.'
            : minutes(inactivity.windowEnd) + inactivity.graceMinutes > 24 * 60
              ? 'Giờ kết thúc cộng thời gian chờ không được vượt quá 24:00.'
              : null
      : null;

  if (query.isPending) {
    return (
      <article className="care-rule-card" aria-busy="true">
        <PageLoader label="Đang tải quy tắc…" />
      </article>
    );
  }
  if (query.isError) {
    return (
      <article className="care-rule-card">
        <ErrorState
          title="Không tải được quy tắc"
          message={getApiErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
          headingLevel={3}
        />
      </article>
    );
  }

  const isInactivity = kind === 'inactivity';
  const { enabled } = config;
  const { title, description, toggle } = RULE_COPY[kind];

  return (
    <article className="care-rule-card" aria-labelledby={`care-rule-${kind}-title`}>
      <div className="care-rule-card__head">
        <div>
          <h3 id={`care-rule-${kind}-title`} className="care-rule-card__title">
            {title}
          </h3>
          <p className="care-rule-card__description">{description}</p>
        </div>
      </div>

      <form
        className="care-rule-form"
        onSubmit={(event) => {
          event.preventDefault();
          setSavedMessage(null);
          if (!validation) save.mutate();
        }}
      >
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={enabled}
            onChange={(event) => {
              setSavedMessage(null);
              const next = event.target.checked;
              if (kind === 'inactivity') setInactivity({ ...inactivity, enabled: next });
              else if (kind === 'care_digest') setDigest({ ...digest, enabled: next });
              else setWeekly({ ...weekly, enabled: next });
            }}
          />
          <span>{toggle}</span>
        </label>

        {!enabled ? null : isInactivity ? (
          <>
            <fieldset className="care-form__group">
              <legend className="field__label">Ngày áp dụng</legend>
              <div className="care-form__weekdays">
                {WEEKDAYS.map((day) => (
                  <label key={day.value} className="care-form__weekday">
                    <input
                      type="checkbox"
                      checked={inactivity.weekdays.includes(day.value)}
                      onChange={() => {
                        setSavedMessage(null);
                        const next = inactivity.weekdays.includes(day.value)
                          ? inactivity.weekdays.filter((value) => value !== day.value)
                          : [...inactivity.weekdays, day.value].sort((a, b) => a - b);
                        setInactivity({ ...inactivity, weekdays: next });
                      }}
                    />
                    <span>{day.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="care-form__grid">
              <TextField
                id={`${kind}-window-start`}
                label="Từ giờ"
                type="time"
                value={inactivity.windowStart}
                onChange={(event) => {
                  setSavedMessage(null);
                  setInactivity({ ...inactivity, windowStart: event.target.value });
                }}
              />
              <TextField
                id={`${kind}-window-end`}
                label="Đến giờ"
                type="time"
                value={inactivity.windowEnd}
                onChange={(event) => {
                  setSavedMessage(null);
                  setInactivity({ ...inactivity, windowEnd: event.target.value });
                }}
              />
              <TextField
                id={`${kind}-min-steps`}
                label="Ít nhất bao nhiêu bước"
                type="number"
                min={0}
                max={100000}
                value={inactivity.minSteps}
                onChange={(event) => {
                  setSavedMessage(null);
                  setInactivity({ ...inactivity, minSteps: Number(event.target.value) });
                }}
              />
              <TextField
                id={`${kind}-grace`}
                label="Chờ thêm (phút)"
                type="number"
                min={0}
                max={240}
                value={inactivity.graceMinutes}
                onChange={(event) => {
                  setSavedMessage(null);
                  setInactivity({ ...inactivity, graceMinutes: Number(event.target.value) });
                }}
              />
            </div>
          </>
        ) : (
          <div className="care-form__grid">
            {kind === 'care_digest_weekly' ? (
              <div className="field">
                <label className="field__label" htmlFor={`${kind}-weekday`}>
                  Ngày gửi
                </label>
                <select
                  id={`${kind}-weekday`}
                  className="field__input"
                  value={weekly.weekday}
                  onChange={(event) => {
                    setSavedMessage(null);
                    setWeekly({ ...weekly, weekday: Number(event.target.value) });
                  }}
                >
                  {WEEKDAY_NAMES.map((name, index) => (
                    <option key={name} value={index + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <TextField
              id={`${kind}-time`}
              label="Giờ gửi"
              type="time"
              value={kind === 'care_digest_weekly' ? weekly.time : digest.time}
              onChange={(event) => {
                setSavedMessage(null);
                const time = event.target.value;
                if (kind === 'care_digest_weekly') setWeekly({ ...weekly, time });
                else setDigest({ ...digest, time });
              }}
            />
          </div>
        )}

        {validation ? (
          <p className="field__error" role="alert">
            {validation}
          </p>
        ) : null}
        {save.isError ? (
          <Alert tone="error" title="Chưa lưu được quy tắc">
            {getApiErrorMessage(save.error, 'Không lưu được cấu hình.')}
          </Alert>
        ) : null}
        {savedMessage ? (
          <p className="care-rule-card__saved" role="status">
            {savedMessage}
          </p>
        ) : null}

        {enabled || query.data.config.enabled ? (
        <div className="care-form__actions">
          <Button type="submit" disabled={save.isPending || Boolean(validation)}>
            {save.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
          {query.data.config.enabled ? (
          <Button
            type="button"
            variant="subtle"
            disabled={runPreview.isPending}
            onClick={() => runPreview.mutate()}
          >
            {runPreview.isPending ? 'Đang xem…' : 'Xem 7 ngày tới'}
          </Button>
          ) : null}
        </div>
        ) : null}
        {runPreview.isError ? (
          <Alert tone="error" title="Chưa xem được lịch">
            {getApiErrorMessage(runPreview.error, 'Không tạo được bản xem trước.')}
          </Alert>
        ) : null}
        {preview ? <PreviewList preview={preview} /> : null}
      </form>
    </article>
  );
}

/**
 * V9.2 — cấu hình nhắc chủ động cho chủ hồ sơ.
 * Không hiện cho người thân: họ chỉ nhận thông báo theo quyền xem số đo.
 */
export function CareRulesSection({ subjectId }: { subjectId: string }) {
  return (
    <section className="care-section care-rules" aria-labelledby="care-rules-heading">
      <h2 id="care-rules-heading" className="visually-hidden">
        Nhắc tự động
      </h2>
      <div className="care-rules__grid">
        <CareRuleCard subjectId={subjectId} kind="inactivity" />
        <CareRuleCard subjectId={subjectId} kind="care_digest" />
        <CareRuleCard subjectId={subjectId} kind="care_digest_weekly" />
      </div>
      <p className="care-disclaimer">Đây là nhắc nhẹ, không phải cảnh báo khẩn.</p>
    </section>
  );
}
