import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AlertPolicyPanel } from './AlertPolicyPanel';
import { errorEnvelope, mockResponse, renderPage, SUBJECT, USER } from '../../test/utils';

const DEFAULT_POLICY = {
  subjectId: SUBJECT.id,
  version: 0,
  source: 'default' as const,
  updatedAt: null,
  config: {
    enabled: false,
    steps: [{ afterMinutes: 10 }, { afterMinutes: 20 }, { afterMinutes: 30 }],
  },
};

function previewResponse(config: { enabled: boolean; steps: Array<{ afterMinutes: number }> }) {
  return {
    generatedAt: '2026-11-30T03:00:00.000Z',
    enabled: config.enabled,
    steps: config.steps.map((step, index) => ({
      level: index + 1,
      afterMinutes: step.afterMinutes,
      channel: 'in_app' as const,
      note: config.enabled
        ? `Nếu cảnh báo vẫn mở sau ${step.afterMinutes} phút, gửi nhắc lại lần ${index + 1} trong ứng dụng.`
        : 'Chính sách đang tắt; sẽ không gửi nhắc lại.',
    })),
    recipients: [{ userId: USER.id, displayName: USER.displayName }],
    recipientCount: 1,
    warnings: config.enabled ? [] : ['Chính sách đang tắt; sẽ không gửi nhắc lại.'],
    disclaimer:
      'Chỉ gửi trong ứng dụng; không tự gọi cấp cứu, không gửi SMS và không thay thế cấp cứu.',
  };
}

describe('AlertPolicyPanel — chính sách nhắc lại cảnh báo (V10a)', () => {
  it('người thân thấy trạng thái không có quyền và không gọi API /alert-policy', async () => {
    let calls = 0;
    renderPage(
      <AlertPolicyPanel subjectId={SUBJECT.id} subjectName={SUBJECT.displayName} isOwner={false} />,
      () => {
        calls += 1;
        return mockResponse(errorEnvelope('Không có quyền.', 'FORBIDDEN'), 403);
      },
    );

    expect(
      await screen.findByText('Chỉ chủ hồ sơ được sửa chính sách nhắc lại'),
    ).toBeInTheDocument();
    expect(calls).toBe(0);
  });

  it('chủ hồ sơ bật nhắc lại: bắt buộc xem trước bản đang chỉnh rồi mới Lưu', async () => {
    const user = userEvent.setup();
    let previewPayload: unknown = null;
    let putPayload: unknown = null;
    renderPage(
      <AlertPolicyPanel subjectId={SUBJECT.id} subjectName={SUBJECT.displayName} isOwner />,
      (url, init) => {
        const u = String(url);
        if (u.endsWith('/alert-policy/previews') && init?.method === 'POST') {
          previewPayload = JSON.parse(String(init.body ?? 'null'));
          return mockResponse(
            previewResponse(
              previewPayload as { enabled: boolean; steps: Array<{ afterMinutes: number }> },
            ),
          );
        }
        if (u.endsWith('/alert-policy') && init?.method === 'PUT') {
          putPayload = JSON.parse(String(init.body ?? 'null'));
          return mockResponse({
            ...DEFAULT_POLICY,
            version: 1,
            source: 'database',
            updatedAt: '2026-11-30T03:05:00.000Z',
            config: putPayload,
          });
        }
        if (u.endsWith('/alert-policy')) return mockResponse(DEFAULT_POLICY);
        return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
      },
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: /Nhắc lại cảnh báo của Bà Năm/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Bật nhắc lại/ }));
    const saveButton = screen.getByRole('button', { name: 'Lưu chính sách' });
    expect(saveButton).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Xem trước chính sách' }));
    const region = await screen.findByRole('region', { name: 'Xem trước chính sách nhắc lại' });
    expect(within(region).getByText(USER.displayName)).toBeInTheDocument();
    expect(within(region).getByText(/không tự gọi cấp cứu/)).toBeInTheDocument();
    expect(previewPayload).toEqual({
      enabled: true,
      steps: [{ afterMinutes: 10 }, { afterMinutes: 20 }, { afterMinutes: 30 }],
    });

    expect(saveButton).not.toBeDisabled();
    await user.click(saveButton);
    expect(await screen.findByText(/Đã lưu chính sách nhắc lại \(phiên bản 1\)/)).toBeInTheDocument();
    expect(putPayload).toEqual(previewPayload);
  });

  it('chặn mốc thời gian không tăng dần trên form và không gửi request', async () => {
    const user = userEvent.setup();
    let previewCalls = 0;
    renderPage(
      <AlertPolicyPanel subjectId={SUBJECT.id} subjectName={SUBJECT.displayName} isOwner />,
      (url, init) => {
        if (String(url).endsWith('/alert-policy/previews') && init?.method === 'POST') {
          previewCalls += 1;
        }
        if (String(url).endsWith('/alert-policy')) return mockResponse(DEFAULT_POLICY);
        return mockResponse(errorEnvelope('Không tìm thấy.', 'NOT_FOUND'), 404);
      },
    );

    const step2 = await screen.findByLabelText('Bậc 2: sau (phút)');
    await user.clear(step2);
    await user.type(step2, '5');

    expect(screen.getByRole('alert')).toHaveTextContent('Mốc thời gian phải tăng dần.');
    expect(screen.getByRole('button', { name: 'Xem trước chính sách' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Lưu chính sách' })).toBeDisabled();
    expect(previewCalls).toBe(0);
  });
});
