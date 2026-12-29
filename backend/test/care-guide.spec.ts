import { CARE_GUIDES, careGuideIdSchema, careGuideSchema } from '@heart-iot/contracts/care-guides';
import { careQuestion, urgentGuide } from '../src/assistant/care-guide-match';

/** Hướng dẫn được chọn không cần model; `ask-model`: xin lời khuyên nhưng chưa rõ mục nào; null: hỏi số liệu. */
function route(question: string): string | null {
  const urgent = urgentGuide(question);
  if (urgent) return urgent;
  const care = careQuestion(question);
  return care ? (care.guide ?? 'ask-model') : null;
}

describe('Hướng dẫn chăm sóc có nguồn (FR-23)', () => {
  it('đủ mục, đúng khuôn, nguồn là trang https và ý cấp cứu luôn nhắc 115', () => {
    expect(CARE_GUIDES.map((guide) => guide.id).sort()).toEqual([...careGuideIdSchema.options].sort());
    for (const guide of CARE_GUIDES) {
      expect(careGuideSchema.parse(guide)).toEqual(guide);
      for (const source of guide.sources) expect(source.url).toMatch(/^https:\/\//);
      if (guide.urgent) expect(guide.urgent).toContain('115');
      // Không kê liều, không nêu tên thuốc.
      expect(JSON.stringify([guide.steps, guide.avoid])).not.toMatch(/\d+ ?(mg|ml|viên)/i);
    }
  });

  it.each([
    ['Bà vừa bị ngã thì phải làm gì?', 'sau-nga'],
    ['ba vua nga xong lam sao', 'sau-nga'],
    ['Làm gì khi người già bị té?', 'sau-nga'],
    ['Cách đỡ người bị ngã', 'sau-nga'],
    ['Hôm nay bà vừa bị ngã', 'sau-nga'],
    ['Bà bị tê nửa người', 'dot-quy'],
    ['Mẹ tôi bị méo miệng', 'dot-quy'],
    ['Dấu hiệu đột quỵ là gì', 'dot-quy'],
    ['ông bị yếu nửa người', 'dot-quy'],
    ['Bà đang đau ngực', 'dau-nguc'],
    ['bà kêu khó thở', 'dau-nguc'],
    ['Quên uống thuốc thì làm sao?', 'quen-thuoc'],
    ['lỡ quên một liều thuốc có phải uống bù không', 'quen-thuoc'],
    ['Làm sao để bà đỡ bị ngã trong nhà tắm?', 'phong-nga'],
    ['Cách phòng ngã cho người già', 'phong-nga'],
    ['phong nga', 'phong-nga'],
    ['Đo huyết áp thế nào cho đúng?', 'do-huyet-ap'],
    ['Nhịp tim bao nhiêu là bình thường?', 'nhip-tim'],
    ['cách đếm mạch', 'nhip-tim'],
    ['Cất thuốc ở đâu thì tốt, có nên để tủ lạnh không', 'cat-thuoc'],
    ['thuốc hết hạn thì bỏ thế nào', 'cat-thuoc'],
    ['Uống nhiều loại thuốc thì làm sao khỏi nhầm', 'nhieu-thuoc'],
    ['Mẹ tôi lẫn, cách nào để uống đúng thuốc sáng chiều', 'nhieu-thuoc'],
    ['Chóng mặt khi đứng dậy', 'chong-mat'],
    ['Trời nắng nóng nên làm gì cho bà', 'nang-nong'],
    ['làm sao để ông chịu uống nước', 'mat-nuoc'],
    ['Bà hay mất ngủ thì nên làm gì', 'giac-ngu'],
    ['Người già nên tập thể dục thế nào', 'van-dong'],
  ])('%s → %s', (question, expected) => {
    expect(route(question)).toBe(expected);
  });

  it.each([
    'Hôm nay thế nào?',
    'Đã uống thuốc chưa?',
    'Nhịp tim 7 ngày qua thế nào?',
    'Có cảnh báo nào đang mở không?',
    'Tuần này bà bị ngã mấy lần?',
    'Hôm nay bà có bị ngã không?',
    'Hôm nay bà đi được bao nhiêu bước?',
    'Bà uống thuốc lúc mấy giờ?',
    'Nhịp tim của bà có bình thường không?',
    'Pin còn bao nhiêu?',
    'Cách xem cảnh báo cũ',
    'Tình hình bà thế nào',
    'nguy cơ đột quỵ của bà có cao không',
  ])('hỏi số liệu hoặc xin dự đoán thì không trả hướng dẫn: %s', (question) => {
    expect(route(question)).toBeNull();
  });

  it('“tê tay” không bị hiểu là “té”', () => {
    expect(route('Bà bị tê tay thì phải làm gì')).toBe('ask-model');
  });

  it.each(['Làm sao để bà ăn ngon hơn?', 'Làm cách nào để bà chịu sạc pin đúng giờ', 'Có nên cho ông ăn nhiều đường không', 'cách chăm da cho người già'])(
    'chưa có mục rõ ràng thì để model chọn: %s',
    (question) => {
      expect(route(question)).toBe('ask-model');
    },
  );
});
