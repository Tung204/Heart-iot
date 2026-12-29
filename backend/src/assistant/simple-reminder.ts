import type { AssistantPlanContent } from '@heart-iot/contracts/assistant';
import { addDays, isoWeekday } from '../common/local-date';

/**
 * Hiểu ngay những câu đặt lịch nói rõ việc và giờ, không cần hỏi AI ("nhắc uống nước lúc 9 giờ sáng").
 * Nguyên tắc: chỉ nhận khi hiểu được TỪNG chữ trong câu; còn một chữ lạ, một con số thừa hay
 * một điều kiện thì trả null để AI xử lý. Thà chậm còn hơn nhắc sai giờ.
 */
export type SimplePlan = { plan: AssistantPlanContent; intent: 'execute' | 'propose' };

// `\b` không hiểu chữ có dấu nên mọi mẫu đều kẹp giữa hai khoảng trắng.
const EDGE_L = '(?<=\\s)';
const EDGE_R = '(?=\\s)';
const CLOCK =
  '(\\d{1,2}) ?(?:h|giờ|g|:) ?(?:(\\d{2})(?: ?(?:p|phút))?|(rưỡi))?(?: (sáng|trưa|chiều|tối|đêm))?';
const TIME = new RegExp(`${EDGE_L}(?:(?:vào )?(?:lúc )?)${CLOCK}(?: (?:và|với) (?:lúc )?${CLOCK})?${EDGE_R}`, 'giu');
const DAILY = new RegExp(`${EDGE_L}(?:mỗi ngày|hằng ngày|hàng ngày)${EDGE_R}`, 'giu');
/** Buổi đứng rời khỏi giờ: "sáng mai lúc 9 giờ", "mỗi tối 8 giờ". Không tính "ăn tối", "bữa trưa". */
const SESSION = new RegExp(
  `(?<!(?:ăn|bữa|cơm)\\s)${EDGE_L}(mỗi |hằng |hàng )?(?:vào )?(?:buổi )?(sáng|trưa|chiều|tối)${EDGE_R}`,
  'giu',
);
const DAY = new RegExp(`${EDGE_L}(?:vào )?(ngày mai|mai|hôm nay|nay)${EDGE_R}`, 'giu');
const COMMAND = new RegExp(
  `${EDGE_L}(?:(?:trợ lý ơi|hãy|giúp|giùm|làm ơn|nhờ|cho) )*(?:(?:tôi|mình) )?(?:(?:đặt|tạo|thêm) (?:cho (?:tôi|mình|bà|ông|mẹ|bố) )?lịch nhắc|(?:đặt|tạo|thêm) lịch|nhắc nhở|nhắc)${EDGE_R}`,
  'giu',
);
const PERSON =
  /^(?:tôi|mình|(?:bà|ông)(?: cụ| nội| ngoại)?|mẹ|má|bố|ba|cả nhà)(?=\s|$)/iu;
const POLITE = /\s(?:nhé|nha|nhá|giúp tôi|giúp mình|giùm tôi|giùm mình)$/iu;

/** Chữ còn lại phải là tên một việc. Gặp bất kỳ dấu hiệu nào dưới đây thì để AI đọc cả câu. */
const UNCLEAR =
  /(?<=\s)(?:sau|trước|khi|lúc|vào|nếu|trừ|không|đừng|chưa|rồi|thôi|và|với|hoặc|hay|cách|cứ|mỗi|hằng|hàng|ngày|tuần|tháng|năm|thứ|chủ|cuối|đầu|mai|mốt|kia|nay|hôm|qua|sáng|chiều|đêm|giờ|phút|tiếng|từ|đến|tới|trong|còn|liều|viên|lần|gấp|tăng|giảm|sửa|xóa|xoá|hủy|huỷ|bỏ|tắt|bật|đổi|chuyển|dời|thay|ngừng|ngưng|dừng|lịch|nhắc|cảnh|báo|như|cũ|mọi|thử|gợi|ý|xuất|nên|cái|này|đó|kia|gì|nào|à|ạ|ừ|thì|là|mà|để|nhịp|coi|xem|hỏi|khoan|lưu|đặt|tạo|định|tính|muốn|dùm|giùm|luôn|lun|nhé|nha|nhá|nghen|e|em)(?=\s)/iu;

const VOWEL = '[aăâeêioôơuưy]';
const SYLLABLE = `(?:ngh|ng|nh|gh|gi|qu|kh|ph|th|tr|ch|[bcdđghklmnpqrstvx])?${VOWEL}+(?:ch|nh|ng|[cmnpt])?`;
/** Mọi tiếng phải đúng vần tiếng Việt: chữ tắt và gõ sai ("nc", "vs", "uôngs") thì để AI đọc. */
const WORDS = new RegExp(`^(?:${SYLLABLE})+(?: (?:${SYLLABLE})+)*$`, 'u');
const withoutTones = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '')
    .normalize('NFC');

function toMinutes(hourText: string, minuteText: string | undefined, half: string | undefined, part: string | undefined): number | null {
  const hour = Number(hourText);
  const minute = half ? 30 : Number(minuteText ?? 0);
  if (hour > 23 || minute > 59) return null;
  // Không nói buổi: chỉ chắc khi không thể hiểu hai cách ("15 giờ", "08:00"); "7 giờ" thì phải hỏi.
  if (!part) return hour >= 13 || hourText.startsWith('0') ? hour * 60 + minute : null;
  const session = part.toLowerCase();
  // "1 giờ trưa" là 13 giờ; còn lại giờ phải nằm đúng buổi, lệch thì không đoán.
  if (session === 'trưa' && hour === 1) return 13 * 60 + minute;
  const range = { sáng: [1, 11], trưa: [11, 12], chiều: [1, 6], tối: [6, 11], đêm: [9, 11] }[session];
  if (!range || hour < range[0]! || hour > range[1]!) return null;
  const late = session === 'chiều' || session === 'tối' || session === 'đêm';
  return (late ? hour + 12 : hour) * 60 + minute;
}

const COMMAND_MARK = '#';
const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function parseSimpleReminder(text: string, now: { today: string; localTime: string }): SimplePlan | null {
  let rest = ` ${text.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/[.!]$/, '').replace(POLITE, '')} `;
  if (rest.length > 160 || /[|#\r\n]/.test(text.trim())) return null;

  /** Lấy ra đúng một chỗ khớp; hai chỗ trở lên là câu nhiều ý. Dấu | giữ chỗ để biết câu bị cắt ở đâu. */
  const take = (pattern: RegExp, mark = '|'): RegExpMatchArray | null | 'many' => {
    const found = [...rest.matchAll(pattern)];
    if (found.length > 1) return 'many';
    const match = found[0];
    if (!match) return null;
    rest = `${rest.slice(0, match.index)}${mark}${rest.slice(match.index + match[0].length)}`;
    return match;
  };

  const command = take(COMMAND, COMMAND_MARK);
  if (!command || command === 'many') return null;
  const time = take(TIME);
  if (!time || time === 'many') return null;
  const daily = take(DAILY);
  const session = take(SESSION);
  const day = take(DAY);
  if (daily === 'many' || day === 'many' || session === 'many') return null;
  // Buổi đứng rời chỉ bổ sung cho đúng một giờ chưa nói buổi.
  if (session && (time[4] !== undefined || time[5] !== undefined)) return null;
  const everyDay = daily !== null || session?.[1] !== undefined;
  if (everyDay && day) return null;

  const first = toMinutes(time[1]!, time[2], time[3], time[4] ?? session?.[2]);
  const second = time[5] === undefined ? undefined : toMinutes(time[5], time[6], time[7], time[8]);
  if (first === null || second === null || first === second) return null;
  const times = [first, ...(second === undefined ? [] : [second])].sort((a, b) => a - b).map(clock);

  // Việc phải nằm sau chữ "nhắc"; phần đứng trước ("đang tính…", "nếu…") làm đổi ý cả câu.
  const [before = '', after = ''] = rest.split(COMMAND_MARK);
  if (before.replace(/\|/g, '').trim() !== '') return null;
  const parts = after
    .split('|')
    .map((part) => part.trim().replace(PERSON, '').trim())
    .filter(Boolean);
  if (parts.length !== 1) return null;
  const job = parts[0]!;
  if (job.length < 3 || job.split(' ').length > 8 || UNCLEAR.test(` ${job} `)) return null;
  // Chữ hoa là tên riêng hoặc chữ tắt; không có dấu nào thì để AI thêm dấu.
  if (!WORDS.test(withoutTones(job)) || !/[^\x00-\x7f]/.test(job)) return null;
  const title = job[0]!.toLocaleUpperCase('vi') + job.slice(1);

  const when = times.join(' và ');
  const build = (startsOn: string, once: boolean, message: string, intent: SimplePlan['intent']): SimplePlan => ({
    intent,
    plan: {
      schemaVersion: 1,
      status: 'ready',
      message,
      reminders: [
        {
          kind: kindOf(title),
          title,
          note: null,
          times,
          weekdays: once ? [isoWeekday(startsOn)] : [1, 2, 3, 4, 5, 6, 7],
          startsOn,
          endsOn: once ? startsOn : null,
          active: true,
        },
      ],
    },
  });

  if (day) {
    const tomorrow = day[1]!.toLowerCase().endsWith('mai');
    // Giờ hôm nay đã qua: để AI hỏi lại thay vì tự dời sang ngày khác.
    if (!tomorrow && times.some((item) => item <= now.localTime)) return null;
    const on = tomorrow ? addDays(now.today, 1) : now.today;
    return build(on, true, `Nhắc “${title}” lúc ${when} ${tomorrow ? 'ngày mai' : 'hôm nay'}, một lần.`, 'execute');
  }
  const startsOn = times.some((item) => item > now.localTime) ? now.today : addDays(now.today, 1);
  return everyDay
    ? build(startsOn, false, `Nhắc “${title}” lúc ${when} mỗi ngày.`, 'execute')
    : build(startsOn, false, `Bạn chưa nói nhắc mấy ngày nên mình để mỗi ngày, lúc ${when}.`, 'propose');
}

type Kind = AssistantPlanContent['reminders'][number]['kind'];
function kindOf(title: string): Kind {
  if (/thuốc|vitamin/iu.test(title)) return 'medication';
  if (/^đo /iu.test(title)) return 'measurement';
  if (/đi bộ|^tập |thể dục|dưỡng sinh/iu.test(title)) return 'activity';
  return 'other';
}
