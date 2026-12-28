import { AssistantModule } from '../src/assistant/assistant.module';
import {
  buildPlannerReminders, findCoveringReminder, PlannerContextService, upcomingCalendar, usualDoneTime,
  type DoneMark, type ExistingReminder,
} from '../src/assistant/planner-context';
import { careReminderCompletions, careReminders, subjects } from '../src/database/schema';
import { createModuleTestApp, registerUser, type TestContext } from './test-app';

const TZ = 'Asia/Ho_Chi_Minh';
const ALL = [1, 2, 3, 4, 5, 6, 7];
const walk: ExistingReminder = { id: 'r1', kind: 'activity', title: 'Đi bộ', times: ['16:30'], weekdays: ALL, startsOn: '2026-10-26', endsOn: null, active: true, archivedAt: null };
const mark = (day: string, done: string, doneDay = day): DoneMark => ({ reminderId: 'r1', occurrenceDate: day, scheduledTime: '16:30', completedAt: new Date(`${doneDay}T${done}:00+07:00`) });
const days = ['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'];

describe('Ngữ cảnh hồ sơ cho planner', () => {
  it('lịch 14 ngày có đúng thứ và số ISO', () => {
    const calendar = upcomingCalendar('2026-11-25');
    expect(Object.keys(calendar)).toHaveLength(14);
    expect(calendar).toMatchObject({ '2026-11-25': 'thứ Tư (3)', '2026-11-26': 'thứ Năm (4)', '2026-11-29': 'Chủ nhật (7)', '2026-12-04': 'thứ Sáu (5)' });
  });

  it.each([
    ['đủ mẫu, ổn định, lệch rõ', [1030, 1035, 1035, 1040, 1045], '17:15'],
    ['ít mẫu', [1035, 1035, 1035, 1035], null],
    ['gần đúng giờ đặt', [990, 995, 1000, 1000, 1005], null],
    ['thất thường', [990, 1000, 1080, 1200, 1300], null],
  ])('thói quen: %s', (_label, minutes, expected) => {
    expect(usualDoneTime('16:30', minutes as number[])).toBe(expected);
  });

  it('chỉ đưa lịch còn hiệu lực; bấm bù hôm khác không tính là giờ làm', () => {
    const reminders = [walk, { ...walk, id: 'r2', active: false }, { ...walk, id: 'r3', endsOn: '2026-11-24' }, { ...walk, id: 'r4', archivedAt: new Date() }];
    const onTime = buildPlannerReminders(reminders, days.map((d) => mark(d, '17:15')), '2026-11-25', TZ);
    expect(onTime).toEqual([{ title: 'Đi bộ', kind: 'activity', times: ['16:30'], weekdays: ALL, startsOn: '2026-10-26', endsOn: null, usuallyDoneAt: { '16:30': '17:15' } }]);
    const late = buildPlannerReminders([walk], days.map((d) => mark(d, '17:15', '2026-11-24')), '2026-11-25', TZ);
    expect(late[0]).not.toHaveProperty('usuallyDoneAt');
  });

  it.each([
    ['trùng hẳn', {}, true], ['chỉ thêm thứ mới', { weekdays: [6, 7] }, false], ['khác giờ', { times: ['17:00'] }, false],
    ['khác việc', { title: 'Đi chợ' }, false], ['khác dấu, hoa thường', { title: 'di BO' }, true], ['lịch cũ hết hạn trước', { endsOn: null }, false],
  ])('nhận ra lịch trùng: %s', (label, change, covered) => {
    const existing = { ...walk, weekdays: [1, 2, 3, 4, 5], endsOn: label === 'lịch cũ hết hạn trước' ? '2026-12-01' : null };
    const wanted = { title: 'Đi bộ', times: ['16:30'], weekdays: [1, 2, 3], startsOn: '2026-11-26', endsOn: '2026-12-02', ...change };
    expect(findCoveringReminder([existing], wanted) !== null).toBe(covered);
  });
});

describe('Đọc ngữ cảnh từ DB', () => {
  let ctx: TestContext;
  beforeAll(async () => { ctx = await createModuleTestApp(AssistantModule); });
  afterAll(async () => { await ctx.close(); });

  it('chỉ lấy đúng hồ sơ, không kèm ghi chú, tên người hay định danh', async () => {
    const owner = await registerUser(ctx.app);
    const [mine, other] = await ctx.db.insert(subjects).values([
      { ownerUserId: owner.session.user.id, displayName: 'Tên riêng tư', timezone: TZ },
      { ownerUserId: owner.session.user.id, displayName: 'Hồ sơ khác', timezone: TZ },
    ]).returning();
    const base = { kind: 'activity', times: ['16:30'], weekdays: ALL, startsOn: '2026-10-26' };
    const [saved] = await ctx.db.insert(careReminders).values([
      { ...base, subjectId: mine!.id, title: 'Đi bộ', note: 'ghi chú riêng tư' }, { ...base, subjectId: other!.id, title: 'Việc hồ sơ khác' },
    ]).returning();
    await ctx.db.insert(careReminderCompletions).values(days.map((day) => ({
      reminderId: saved!.id, subjectId: mine!.id, occurrenceDate: day, scheduledTime: '16:30', status: 'done', completedAt: new Date(`${day}T17:15:00+07:00`),
    })));
    const result = await ctx.app.get(PlannerContextService).reminders(mine!.id, TZ, new Date('2026-11-25T03:00:00Z'));
    expect(result).toEqual([{ title: 'Đi bộ', kind: 'activity', times: ['16:30'], weekdays: ALL, startsOn: '2026-10-26', endsOn: null, usuallyDoneAt: { '16:30': '17:15' } }]);
    expect(JSON.stringify(result)).not.toMatch(/riêng tư|hồ sơ khác/);
    expect(JSON.stringify(result)).not.toContain(saved!.id);
  });
});
