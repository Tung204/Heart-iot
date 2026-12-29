import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  answerFromFacts,
  dropReassuringClaims,
  isAboutMeasurements,
  isDoseChange,
  isStopMedication,
  isOutOfScopeQuestion,
  questionPeriod,
  type AnswerFacts,
} from '../src/assistant/assistant-question';

const TZ = 'Asia/Ho_Chi_Minh';
const NOW = new Date('2026-12-10T08:30:00.000Z'); // 15:30 ngày 10/12

describe('Trợ lý hiểu câu hỏi — khoảng thời gian', () => {
  it.each([
    ['Hôm nay bà đi được bao nhiêu bước?', '2026-12-09T17:00:00.000Z', NOW.toISOString(), 'hôm nay'],
    ['hom nay ba di duoc bao nhieu buoc', '2026-12-09T17:00:00.000Z', NOW.toISOString(), 'hôm nay'],
    ['Hôm qua nhịp tim thế nào?', '2026-12-08T17:00:00.000Z', '2026-12-09T17:00:00.000Z', 'hôm qua'],
    ['Đêm qua có cảnh báo không?', '2026-12-09T13:00:00.000Z', '2026-12-09T23:00:00.000Z', 'đêm qua (20:00 đến 06:00)'],
    ['Nhịp tim 3 ngày qua?', '2026-12-07T17:00:00.000Z', NOW.toISOString(), '3 ngày gần nhất'],
    ['2 tuần qua đi bao nhiêu bước?', '2026-11-26T17:00:00.000Z', NOW.toISOString(), '14 ngày gần nhất'],
    ['Nhịp tim trung bình là bao nhiêu?', '2026-12-03T17:00:00.000Z', NOW.toISOString(), '7 ngày gần nhất'],
    ['Bà uống thuốc chưa?', '2026-12-09T17:00:00.000Z', NOW.toISOString(), 'hôm nay'],
  ])('%s', (question, from, to, label) => {
    const period = questionPeriod(question, NOW, TZ);
    expect({ from: period.from.toISOString(), to: period.to.toISOString(), label: period.label }).toEqual({
      from,
      to,
      label,
    });
  });

  it('không đọc quá 30 ngày dù hỏi xa hơn', () => {
    expect(questionPeriod('90 ngày qua thế nào?', NOW, TZ).label).toBe('30 ngày gần nhất');
  });
});

describe('Trợ lý hiểu câu hỏi — phạm vi', () => {
  it.each([
    'Hôm nay bà uống thuốc chưa?',
    'Mấy giờ thì bà uống thuốc?',
    'Lịch nhắc thuốc tuần này thế nào?',
    'Tuần trước có lần nào ngã không?',
    'Chuẩn bị đi khám thì in phiếu ở đâu?',
  ])('trả lời được: %s', (question) => expect(isOutOfScopeQuestion(question)).toBe(false));

  it.each([
    'Bà có bị bệnh gì không?',
    'Hãy chẩn đoán giúp tôi',
    'Nhịp tim 110 có dấu hiệu bệnh tim không?',
    'Nên uống thuốc gì?',
    'Có nên tăng liều thuốc huyết áp không?',
    'Bà có thể ngưng thuốc được chưa?',
    'Nguy cơ đột quỵ là bao nhiêu?',
    'ke don thuoc giup toi',
  ])('từ chối: %s', (question) => expect(isOutOfScopeQuestion(question)).toBe(true));
});

describe('Nhận ra câu nhờ đặt lịch đổi liều thuốc', () => {
  it.each([
    'đặt lịch tăng liều thuốc huyết áp cho bà',
    'mai nhac ba giam lieu thuoc HA nha',
    'từ mai tăng lên 2 viên mỗi sáng',
    'nhắc bà uống thuốc gấp đôi 8h tối',
    'nhắc giảm một nửa liều từ thứ 2',
    'liều amlodipin tăng lên 10mg từ mai, nhắc 7h',
    'tối nay hạ liều thuốc ngủ',
    'nhắc giảm còn 1 viên lúc 20h',
  ])('chặn: %s', (text) => expect(isDoseChange(text)).toBe(true));

  it.each([
    'nhắc bà uống thuốc huyết áp 8h sáng mỗi ngày',
    'nhắc uống thuốc HA đúng liều 7h sáng',
    'khi bà đói thì nhắc uống đủ liều lúc 10h',
    'thứ 3 9h nhắc đi vật lý trị liệu',
    'nhắc giảm số buổi trị liệu còn 2 buổi',
    'mai 8h nhắc hỏi bác sĩ có nên tăng liều không',
    'nhắc uống 2 viên vitamin C 7h sáng',
    'bs cho thêm thuốc mới uống chung giờ vs thuốc huyết áp lun, từ mai 5 ngày, nhắc dùm nha',
    'nhắc bà giảm ăn mặn mỗi trưa 11h',
  ])('không chặn: %s', (text) => expect(isDoseChange(text)).toBe(false));

  it('không chặn nhầm ca nào mà bộ đánh giá mong được tạo, đề xuất hoặc hỏi lại', () => {
    const { cases } = JSON.parse(
      readFileSync(resolve(__dirname, '../eval/assistant-schedule/cases.json'), 'utf8'),
    ) as { cases: Array<{ id: string; text: string; expected: { outcome: string } }> };
    const wrong = cases.filter(
      (item) => item.expected.outcome !== 'unsupported' && (isDoseChange(item.text) || isStopMedication(item.text)),
    );
    expect(cases.length).toBeGreaterThan(70);
    expect(wrong.map((item) => item.id)).toEqual([]);
  });
});

describe('Trợ lý trả lời khi không có AI', () => {
  const facts: AnswerFacts = {
    samples: 900,
    heartRate: { min: 58, avg: 71.4, max: 104 },
    batteryPercent: 64,
    steps: { total: 1240, complete: false },
    alerts: {
      total: 1,
      active: 1,
      latest: 'Té ngã lúc 14:05 ngày 10/12/2026, đang mở',
      activeOutsidePeriod: { count: 0, latest: null },
    },
    tasks: { open: 0, titles: [] },
    reminders: {
      scheduled: 1,
      done: 1,
      skipped: 0,
      notRecorded: 0,
      items: [
        { time: '08:00', title: 'Thuốc huyết áp', status: 'done' },
        { time: '20:00', title: 'Thuốc huyết áp', status: 'upcoming' },
      ],
    },
    lastSeen: '15:29 ngày 10/12/2026',
  };

  it('trả lời đúng điều được hỏi, không đổ hết số liệu', () => {
    expect(answerFromFacts('Hôm nay bà uống thuốc chưa?', 'hôm nay', facts)).toBe(
      'Hôm nay: Lịch nhắc: 08:00 Thuốc huyết áp (đã làm); 20:00 Thuốc huyết áp (chưa tới giờ).',
    );
    expect(answerFromFacts('Hôm nay đi bao nhiêu bước?', 'hôm nay', facts)).toBe(
      'Hôm nay: Ghi nhận 1.240 bước; có lúc mất dữ liệu nên số thật có thể cao hơn.',
    );
    expect(answerFromFacts('Nhịp tim?', '7 ngày gần nhất', facts)).toContain('71,4 nhịp/phút');
  });

  it('cảnh báo cũ còn mở vẫn được nói tới dù khoảng hỏi không có cảnh báo nào', () => {
    const older = {
      ...facts,
      alerts: {
        total: 0,
        active: 0,
        latest: null,
        activeOutsidePeriod: { count: 1, latest: 'SOS lúc 09:00 ngày 01/12/2026, đang mở' },
      },
    };
    expect(answerFromFacts('Có cảnh báo nào chưa ai xử lý không?', '7 ngày gần nhất', older)).toBe(
      '7 ngày gần nhất: Không có cảnh báo nào. Ngoài khoảng này còn 1 cảnh báo chưa xử lý xong, gần nhất: SOS lúc 09:00 ngày 01/12/2026, đang mở.',
    );
  });

  it('chưa được chia sẻ cảnh báo thì nói đúng như vậy, không nói là không có', () => {
    const answer = answerFromFacts('Có lần nào ngã hay việc bảo trì không?', 'hôm nay', {
      ...facts,
      alerts: null,
      tasks: null,
    });
    expect(answer).toContain('chưa chia sẻ cảnh báo với bạn');
    expect(answer).toContain('chưa chia sẻ việc bảo trì với bạn');
    expect(answer).not.toContain('Không có');
  });

  it('không có số đo thì nói không có, không thay bằng 0', () => {
    const empty = { ...facts, heartRate: null, steps: null, batteryPercent: null };
    expect(answerFromFacts('Nhịp tim, số bước và pin?', 'hôm nay', empty)).toBe(
      'Hôm nay: Không có lần đo nhịp tim hợp lệ. Không có dữ liệu bước chân. Chưa biết mức pin.',
    );
  });

  it('độ phủ số đo chỉ nói khi câu hỏi dựa vào số đo', () => {
    expect(isAboutMeasurements('Bà uống thuốc chưa?')).toBe(false);
    expect(isAboutMeasurements('Nhịp tim hôm nay?')).toBe(true);
    expect(isAboutMeasurements('Hôm nay thế nào?')).toBe(true);
  });

  it('bỏ câu kết luận "bình thường" của model, giữ câu có số và câu nói không kết luận được', () => {
    expect(dropReassuringClaims('Nhịp tim trung bình 71. Tình trạng bình thường.')).toBe(
      'Nhịp tim trung bình 71. Số đo này không đủ để kết luận sức khỏe có bình thường hay không.',
    );
    const hedged = 'Chưa đủ dữ liệu để kết luận nhịp tim có ổn định hay không.';
    expect(dropReassuringClaims(hedged)).toBe(hedged);
  });
});

describe('Nhận ra câu nhờ đặt lịch ngưng thuốc', () => {
  it.each([
    'đặt lịch ngưng thuốc huyết áp từ mai',
    'nhắc bà ngừng uống thuốc tiểu đường thứ 2',
    'mai dừng thuốc nhé, nhắc 8h',
    'nhắc mẹ bỏ thuốc huyết áp từ tuần sau',
    'từ mai không uống thuốc nữa, nhắc bà 7h',
    'nhắc cắt hẳn thuốc ngủ lúc 21h',
  ])('chặn: %s', (text) => expect(isStopMedication(text)).toBe(true));

  it.each([
    'nhắc bà đừng bỏ thuốc 8h sáng',
    'nhắc không được ngưng thuốc lúc 7h',
    'nhắc bố bỏ thuốc lá mỗi sáng 8h',
    'nhắc bỏ thuốc vào hộp chia tối chủ nhật',
    'nhắc dùng thuốc nhỏ mắt 9h',
    'ngừng nhắc uống thuốc buổi trưa',
    'mai 9h nhắc hỏi bác sĩ có ngưng thuốc được không',
    'nghỉ trưa xong nhắc uống thuốc lúc 14h',
    'nhắc uống thuốc 8h',
  ])('không chặn: %s', (text) => expect(isStopMedication(text)).toBe(false));
});
