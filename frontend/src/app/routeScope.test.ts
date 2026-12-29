import { describe, expect, it } from 'vitest';
import { resolveRouteScope } from './routeScope';

describe('routeScope — nhắc chăm sóc và phiếu đi khám', () => {
  it('/app là Hôm nay, /app/assistant là Trợ lý, /app/care là Lịch nhắc; đều dùng hồ sơ đang chọn', () => {
    expect(resolveRouteScope('/app')).toEqual({ section: 'today', context: 'selected', inbox: false });
    for (const path of ['/app/assistant', '/app/assistant/planner-preview', '/app/assistant/automation-preview']) {
      expect(resolveRouteScope(path)).toEqual({ section: 'assistant', context: 'selected', inbox: false });
    }
    expect(resolveRouteScope('/app/care')).toEqual({ section: 'care', context: 'selected', inbox: false });
    expect(resolveRouteScope('/app/care/')).toEqual({ section: 'care', context: 'selected', inbox: false });
  });

  it('/app/history/report sáng mục Sức khỏe, không phải Người thân', () => {
    expect(resolveRouteScope('/app/history/report')).toMatchObject({
      section: 'health',
      context: 'selected',
    });
    // Query from/to không làm đổi section.
    expect(resolveRouteScope('/app/history/report', '?from=2026-11-01&to=2026-11-19')).toMatchObject(
      { section: 'health', context: 'selected' },
    );
  });

  it('Bảng theo dõi thuộc mục Sức khỏe; danh sách không gắn với một người', () => {
    expect(resolveRouteScope('/app/studio')).toEqual({ section: 'health', context: 'none', inbox: false });
    for (const path of ['/app/studio/abc', '/app/studio/abc/data']) {
      expect(resolveRouteScope(path)).toEqual({ section: 'health', context: 'pinned', inbox: false });
    }
  });

  it('lịch sử, hồ sơ, vòng đeo và hộp thông báo', () => {
    expect(resolveRouteScope('/app/history')).toMatchObject({ section: 'health' });
    expect(resolveRouteScope('/app/subjects')).toMatchObject({
      section: 'people',
      context: 'collection',
    });
    expect(resolveRouteScope('/app/devices')).toMatchObject({
      section: 'people',
      context: 'selected',
    });
    expect(resolveRouteScope('/app/alerts', '?view=notifications')).toMatchObject({
      section: 'alerts',
      inbox: true,
      context: 'none',
    });
  });
});
