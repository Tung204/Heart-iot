import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SUBJECT_DATA } from './testFixtures';
import { WidgetPreview } from './widgets';

const CONFIG = {
  version: 1 as const,
  layout: 'stack' as const,
  widgets: [
    { id: 'a', type: 'alerts' as const, title: 'Cảnh báo', span: 1 as const },
    { id: 's', type: 'summary' as const, title: 'Tổng hợp', span: 1 as const },
    { id: 't', type: 'tasks' as const, title: 'Công việc', span: 1 as const },
  ],
};

describe('WidgetPreview — phần chưa được chia sẻ', () => {
  it('nói là chưa được chia sẻ, không nói là không có cảnh báo hay công việc', () => {
    render(
      <WidgetPreview
        config={CONFIG}
        data={{
          ...SUBJECT_DATA,
          alerts: null,
          tasks: null,
          summary: { ...SUBJECT_DATA.summary!, alertsTotal: null, alertsResolved: null },
        }}
      />,
    );
    expect(screen.getAllByText('Bạn chưa được xem phần này.')).toHaveLength(3);
    expect(screen.queryByText(/Không có cảnh báo|Không có việc sửa chữa|0 cảnh báo/)).toBeNull();
  });
});
