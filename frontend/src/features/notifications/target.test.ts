import { describe, expect, it } from 'vitest';
import { notificationPath } from './target';

describe('notificationPath', () => {
  const base = { incidentId: null, subjectId: 's1' };
  it('mỗi loại thông báo có nơi mở thật, không dẫn tới /app/alerts/null', () => {
    expect(notificationPath({ ...base, kind: 'alert', incidentId: 'i1' })).toBe('/app/alerts/i1');
    expect(notificationPath({ ...base, kind: 'sharing' })).toBe('/app/subjects/s1/share');
    for (const kind of ['care_digest', 'care_rule'] as const) {
      expect(notificationPath({ ...base, kind })).toBe('/app/alerts?view=notifications');
    }
  });
});
