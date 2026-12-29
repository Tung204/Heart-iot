import { describe, expect, it } from 'vitest';
import { detectIntent, prescriptionText, wantsHeartChart } from './intent';

describe('Hiểu câu là hỏi hay đặt lịch', () => {
  it.each([
    'Nhắc uống nước lúc 9 giờ',
    'nhac ba uong thuoc 8h toi',
    'Đặt lịch tái khám sáng mai',
    'Giúp tôi tạo lịch đi bộ 6h30',
    'Gợi ý lịch đi bộ',
    'Nhắc tôi đo huyết áp được không?',
    'uống thuốc 8h sáng và 8h tối',
    'Đề xuất lịch nhắc theo đơn này, chưa lưu:\nAmlodipin 7 giờ sáng',
  ])('đặt lịch: %s', (text) => expect(detectIntent(text)).toBe('schedule'));

  it.each([
    'Hôm nay thế nào?',
    'Đã uống thuốc chưa?',
    'Nhịp tim 7 ngày qua thế nào?',
    'Có cảnh báo nào đang mở không',
    'hom nay ba di bao nhieu buoc',
    'Hôm nay đã làm những việc nào trong lịch nhắc?',
    '8 giờ sáng nay nhịp tim bao nhiêu?',
    'Bà vừa ngã lúc 8 giờ',
    'Bà đang đau ngực',
  ])('hỏi: %s', (text) => expect(detectIntent(text)).toBe('ask'));

  it('đang nói dở về lịch thì câu trả lời ngắn vẫn là đặt lịch, câu hỏi khác thì không', () => {
    expect(detectIntent('7h ngày thường', true)).toBe('schedule');
    expect(detectIntent('8 giờ được không?', true)).toBe('schedule');
    expect(detectIntent('buổi tối', true)).toBe('schedule');
    expect(detectIntent('cách ngày, 8 giờ sáng', true)).toBe('schedule');
    expect(detectIntent('Nhịp tim hôm nay thế nào?', true)).toBe('ask');
    expect(detectIntent('bà vừa bị ngã', true)).toBe('ask');
  });

  it('chỉ vẽ biểu đồ khi hỏi về nhịp tim', () => {
    expect(wantsHeartChart('Nhịp tim tuần này?')).toBe(true);
    expect(wantsHeartChart('Pin còn bao nhiêu?')).toBe(false);
  });
});

describe('Chữ đọc từ đơn thuốc', () => {
  it('bỏ dòng nhận dạng và chẩn đoán, giữ thuốc và giờ', () => {
    const text = prescriptionText(
      'BỆNH VIỆN MẪU\nĐƠN THUỐC\nHọ và tên: Nguyễn Văn Mẫu\nTuổi: 70\nĐịa chỉ: 1 Đường Mẫu\nSĐT: 0900000000\nChẩn đoán: mẫu\n1. Amlodipin  5mg\n Uống 7 giờ sáng\n--\nTái khám sau 30 ngày\nBác sĩ: Trần Mẫu',
    );
    expect(text).toBe('1. Amlodipin 5mg\nUống 7 giờ sáng\nTái khám sau 30 ngày');
  });
});
