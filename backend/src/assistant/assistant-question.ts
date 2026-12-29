import type { ReminderDay } from '@heart-iot/contracts/reminders';
import { addDays, formatDateVi } from '../common/local-date';
import { localDateKey } from '../measurements/insights';
import { zonedDayToUtcRange } from '../measurements/time-utils';

/**
 * Hiểu câu hỏi trước khi gọi model: hỏi về khoảng nào, có nằm ngoài phạm vi
 * không, và câu trả lời dựng từ số liệu khi không có AI. Hàm thuần, không DB.
 */

export type QuestionPeriod = { from: Date; to: Date; label: string };

const MAX_DAYS = 30;
const DEFAULT_DAYS = 7;

/** Có dấu hay không dấu đều hiểu: nhiều người gõ điện thoại không bỏ dấu. */
export function normalizeQuestion(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * "Hôm nay bà đi được bao nhiêu bước?" phải trả số của hôm nay. Không nêu thời
 * gian thì lấy 7 ngày gần nhất và câu trả lời luôn nói rõ đang nói về khoảng nào.
 */
export function questionPeriod(question: string, now: Date, timezone: string): QuestionPeriod {
  const text = normalizeQuestion(question);
  const today = localDateKey(now, timezone);
  const day = (offset: number, label: string): QuestionPeriod => {
    const range = zonedDayToUtcRange(addDays(today, -offset), timezone);
    return { from: range.from, to: offset === 0 ? now : range.to, label };
  };
  const lastDays = (days: number): QuestionPeriod => ({
    from: zonedDayToUtcRange(addDays(today, -(days - 1)), timezone).from,
    to: now,
    label: `${days} ngày gần nhất`,
  });

  const explicit = text.match(/(\d{1,3})\s*(ngay|tuan)\b/);
  if (explicit) {
    const days = Number(explicit[1]) * (explicit[2] === 'tuan' ? 7 : 1);
    if (days >= 1) return lastDays(Math.min(days, MAX_DAYS));
  }
  if (/\bhom kia\b/.test(text)) return day(2, 'hôm kia');
  if (/\b(dem qua|toi qua|dem hom qua|toi hom qua)\b/.test(text)) {
    const midnight = zonedDayToUtcRange(today, timezone).from.getTime();
    return {
      from: new Date(midnight - 4 * 3_600_000),
      to: new Date(Math.min(midnight + 6 * 3_600_000, now.getTime())),
      label: 'đêm qua (20:00 đến 06:00)',
    };
  }
  if (/\bhom qua\b/.test(text)) return day(1, 'hôm qua');
  if (/\b(hom nay|sang nay|trua nay|chieu nay|toi nay|bay gio|hien tai|hien gio|luc nay)\b/.test(text)) {
    return day(0, 'hôm nay');
  }
  if (/\b(thang nay|thang qua|thang truoc|mot thang|1 thang)\b/.test(text)) return lastDays(MAX_DAYS);
  // Việc theo giờ trong ngày ("uống thuốc chưa?") mặc định là chuyện hôm nay.
  if (/\b(uong thuoc|nhac|viec)\b.*\bchua\b/.test(text)) return day(0, 'hôm nay');
  return lastDays(DEFAULT_DAYS);
}

/**
 * Chỉ từ chối khi người hỏi muốn chẩn đoán, chọn thuốc, đổi liều hoặc dự đoán.
 * Nhắc tới chữ "thuốc" không phải là xin kê đơn: "bà uống thuốc chưa?" là câu
 * hỏi về lịch nhắc và có dữ liệu để trả lời.
 */
const OUT_OF_SCOPE_PATTERNS: readonly RegExp[] = [
  /\bch(an|uan) doan\b/,
  /\bbenh (gi|nao|tim|ly|nang|nhe)\b/,
  /\b(bi|mac|co|dau hieu|trieu chung)\b[^.?!]{0,20}\bbenh\b/,
  /\b(ke don|ke thuoc|ke toa|toa thuoc)\b/,
  /\bthuoc (gi|nao)\b/,
  /\b(lieu|lieu luong|qua lieu)\b[^.?!]{0,30}\b(thuoc|uong|vien|mg)\b/,
  /\b(thuoc|uong|vien|tang|giam|doi)\b[^.?!]{0,20}\blieu\b/,
  /\b(nen|can|co the|phai)\b[^.?!]{0,20}\b(uong|doi|ngung|bo|them|giam|tang)\b[^.?!]{0,20}\bthuoc\b/,
  /\b(doi|ngung|bo|thay|tang|giam) thuoc\b/,
  /\b(dieu tri|chua benh|chua tri)\b/,
  /\b(nguy co|du doan|tien luong)\b/,
  /\b(diagnos|prescri|medic|drug|risk|prognos|disease)/,
];

export function isOutOfScopeQuestion(question: string): boolean {
  const text = normalizeQuestion(question);
  return OUT_OF_SCOPE_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Câu nhờ đặt lịch **đổi liều** thuốc: tăng, giảm, gấp đôi, đổi số viên.
 * Uống đúng liều đang dùng và nhắc hỏi bác sĩ về liều vẫn là lịch bình thường.
 * "trị liệu", "liệu trình" bỏ dấu cũng thành "lieu" nên phải loại ra.
 */
const DOSE_CHANGE_PATTERNS: readonly RegExp[] = [
  /\b(tang|giam|doi|nang|thay|bot|nhan doi|gap doi|gap ba|x2)( (them|len|xuong|bot|lai|sang|cai|so|muc|gap doi|gap ba|mot nua|nua|1 nua))* lieu\b(?! trinh)/,
  /\blieu\b(?! trinh)[^.?!,]{0,25}\b(tang|giam|nang) (len|xuong|con|them|gap|bot)\b/,
  /\b(tang|giam|bot|nang)( (them|len|xuong|bot|con|thanh))* (\d+([.,/]\d+)?|mot|hai|ba|nua) ?(vien|mg|ml|giot|goi)\b/,
  /\b(uong|thuoc)\b[^.?!,]{0,20}\b(gap doi|gap ba)\b/,
];

export function isDoseChange(text: string): boolean {
  const plain = normalizeQuestion(text);
  if (/\b(hoi|goi|gap|kham|hen)\b[^.?!]{0,20}\b(bac si|bs|duoc si)\b/.test(plain)) return false;
  return DOSE_CHANGE_PATTERNS.some((pattern) => pattern.test(plain)) || /hạ (bớt )?liều/i.test(text);
}

/**
 * Câu nhờ đặt lịch **ngưng thuốc**. "đừng bỏ thuốc", "bỏ thuốc lá", "bỏ thuốc vào hộp"
 * và "ngừng nhắc uống thuốc" là việc khác nên không chặn.
 */
export function isStopMedication(text: string): boolean {
  const plain = normalizeQuestion(text);
  if (/\b(hoi|goi|gap|kham|hen)\b[^.?!]{0,20}\b(bac si|bs|duoc si)\b/.test(plain)) return false;
  const stops = /(?<!\b(dung|khong|khoi|chua|quen|tranh|cam) (duoc |co |nen |tu y |tu )?)\b(ngung|ngat|cat|bo|nghi)( (han|luon|bot|uong|xai|dung|cac|het|toan bo))* thuoc\b(?! (la|lao|vao|ra|trong|len|o)\b)/;
  if (stops.test(plain)) return true;
  // "dừng", "đừng" và "dùng" bỏ dấu đều thành "dung" nên phải xem chữ có dấu.
  return /(dừng|thôi)( (hẳn|luôn|uống|dùng))* thuốc(?! lá| lào)/iu.test(text.normalize('NFC'))
    || /\b(khong|thoi) (uong|dung) thuoc[^.?!,]{0,20}\bnua\b/.test(plain);
}

// ---------------------------------------------------------------------------
// Lịch nhắc trong khoảng hỏi
// ---------------------------------------------------------------------------

export type ReminderFacts = {
  scheduled: number;
  done: number;
  skipped: number;
  /** Đã tới giờ mà chưa ai đánh dấu; không đồng nghĩa là chưa làm. */
  notRecorded: number;
  /** Chỉ có khi hỏi về một ngày cụ thể. */
  items: Array<{
    time: string;
    title: string;
    status: 'done' | 'skipped' | 'not_recorded' | 'upcoming';
  }>;
};

const MAX_REMINDER_ITEMS = 20;

export function reminderFactsOfDay(day: ReminderDay, nowTime: string | null): ReminderFacts {
  const items = day.items.map((item) => ({
    time: item.time,
    title: item.reminder.title.slice(0, 120),
    status:
      item.status !== 'pending'
        ? item.status
        : nowTime !== null && item.time > nowTime
          ? ('upcoming' as const)
          : ('not_recorded' as const),
  }));
  const count = (status: string) => items.filter((item) => item.status === status).length;
  return {
    scheduled: items.length - count('upcoming'),
    done: count('done'),
    skipped: count('skipped'),
    notRecorded: count('not_recorded'),
    items: items.slice(0, MAX_REMINDER_ITEMS),
  };
}

// ---------------------------------------------------------------------------
// Trả lời bằng số liệu khi không có AI
// ---------------------------------------------------------------------------

export type AnswerFacts = {
  samples: number;
  heartRate: { min: number; avg: number; max: number } | null;
  batteryPercent: number | null;
  steps: { total: number; complete: boolean } | null;
  /** null: chủ hồ sơ chưa chia sẻ cảnh báo với người hỏi. */
  alerts: {
    total: number;
    active: number;
    latest: string | null;
    /** Còn mở nhưng xảy ra ngoài khoảng hỏi: không được im lặng bỏ qua. */
    activeOutsidePeriod: { count: number; latest: string | null };
  } | null;
  /** null: cùng quyền với cảnh báo. */
  tasks: { open: number; titles: string[] } | null;
  reminders: ReminderFacts;
  /** Lần nhận số đo cuối, đã đổi sang giờ của hồ sơ. */
  lastSeen: string | null;
};

type Topic = 'heart' | 'steps' | 'battery' | 'alerts' | 'tasks' | 'reminders' | 'last_seen';

const TOPIC_PATTERNS: ReadonlyArray<[Topic, RegExp]> = [
  ['heart', /\b(nhip tim|tim|bpm|mach)\b/],
  ['steps', /\b(buoc|di bo|di lai|van dong|di duoc)\b/],
  ['battery', /\b(pin|sac)\b/],
  ['alerts', /\b(canh bao|nga|te|sos|cap cuu|su co)\b/],
  ['tasks', /\b(bao tri|cong viec|sua chua)\b/],
  ['reminders', /\b(thuoc|nhac|lich|uong|hen)\b/],
  ['last_seen', /\b(lan cuoi|gan nhat|ket noi|mat mang|online|offline)\b/],
];

const REMINDER_WORDS: Record<ReminderFacts['items'][number]['status'], string> = {
  done: 'đã làm',
  skipped: 'đã bỏ qua',
  not_recorded: 'chưa ghi nhận',
  upcoming: 'chưa tới giờ',
};

function sentence(topic: Topic, facts: AnswerFacts): string {
  switch (topic) {
    case 'heart':
      return facts.heartRate
        ? `Nhịp tim trung bình ${vi(facts.heartRate.avg)} nhịp/phút, thấp nhất ${vi(facts.heartRate.min)}, cao nhất ${vi(facts.heartRate.max)}.`
        : 'Không có lần đo nhịp tim hợp lệ.';
    case 'steps':
      if (!facts.steps) return 'Không có dữ liệu bước chân.';
      return facts.steps.complete
        ? `Đi được ${vi(facts.steps.total)} bước.`
        : `Ghi nhận ${vi(facts.steps.total)} bước; có lúc mất dữ liệu nên số thật có thể cao hơn.`;
    case 'battery':
      return facts.batteryPercent === null
        ? 'Chưa biết mức pin.'
        : `Pin ở lần đo cuối là ${facts.batteryPercent}%.`;
    case 'alerts': {
      if (!facts.alerts) return 'Người quản lý chưa chia sẻ cảnh báo với bạn nên trợ lý không trả lời được phần này.';
      const outside = facts.alerts.activeOutsidePeriod;
      const older =
        outside.count > 0
          ? ` Ngoài khoảng này còn ${outside.count} cảnh báo chưa xử lý xong${outside.latest ? `, gần nhất: ${outside.latest}` : ''}.`
          : '';
      if (facts.alerts.total === 0) return `Không có cảnh báo nào.${older}`;
      const active = facts.alerts.active > 0 ? `, ${facts.alerts.active} chưa xử lý xong` : ', đều đã xử lý';
      const latest = facts.alerts.latest ? ` Gần nhất: ${facts.alerts.latest}.` : '';
      return `Có ${facts.alerts.total} cảnh báo${active}.${latest}${older}`;
    }
    case 'tasks':
      if (!facts.tasks) return 'Người quản lý chưa chia sẻ việc bảo trì với bạn.';
      return facts.tasks.open === 0
        ? 'Không có việc bảo trì đang mở.'
        : `Có ${facts.tasks.open} việc bảo trì đang mở: ${facts.tasks.titles.join('; ')}.`;
    case 'reminders': {
      const { items, scheduled, done, skipped, notRecorded } = facts.reminders;
      if (items.length > 0) {
        return `Lịch nhắc: ${items.map((item) => `${item.time} ${item.title} (${REMINDER_WORDS[item.status]})`).join('; ')}.`;
      }
      if (scheduled === 0) return 'Không có lịch nhắc nào tới giờ.';
      return `Lịch nhắc: ${scheduled} lần tới giờ, đã làm ${done}, bỏ qua ${skipped}, chưa ghi nhận ${notRecorded}.`;
    }
    case 'last_seen':
      return facts.lastSeen
        ? `Lần nhận số đo cuối lúc ${facts.lastSeen}.`
        : 'Chưa nhận được số đo nào.';
  }
}

function askedTopics(question: string): Topic[] {
  const text = normalizeQuestion(question);
  return TOPIC_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([topic]) => topic);
}

/** Câu có nhắc tới thứ ứng dụng đang theo dõi (nhịp tim, bước, pin, cảnh báo, lịch nhắc…). */
export function mentionsMonitoring(question: string): boolean {
  return askedTopics(question).length > 0;
}

/**
 * Phần được hỏi mà chủ hồ sơ chưa chia sẻ. `whole`: cả câu hỏi chỉ xoay quanh phần đó.
 */
export function unsharedParts(
  question: string,
  facts: AnswerFacts,
): { whole: boolean; text: string } | null {
  const topics = askedTopics(question);
  const hidden = topics.filter(
    (topic) =>
      (topic === 'alerts' && !facts.alerts) || (topic === 'tasks' && !facts.tasks),
  );
  if (hidden.length === 0) return null;
  return {
    whole: hidden.length === topics.length,
    text: hidden.map((topic) => sentence(topic, facts)).join(' '),
  };
}

/** Độ phủ số đo chỉ đáng nói khi câu hỏi dựa vào số đo, không phải khi hỏi lịch nhắc. */
export function isAboutMeasurements(question: string): boolean {
  const topics = askedTopics(question);
  return topics.length === 0 || topics.some((topic) => topic === 'heart' || topic === 'steps');
}

/** Trả lời đúng điều được hỏi; hỏi chung chung thì tóm các mục chính. */
export function answerFromFacts(question: string, label: string, facts: AnswerFacts): string {
  const asked = askedTopics(question);
  const topics: Topic[] = asked.length > 0 ? asked : ['heart', 'steps', 'alerts', 'reminders'];
  const heading = `${label.charAt(0).toUpperCase()}${label.slice(1)}:`;
  return [heading, ...topics.map((topic) => sentence(topic, facts))].join(' ');
}

function vi(value: number): string {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
}

/** `HH:mm ngày DD/MM/YYYY` theo giờ hồ sơ, để người đọc (và model) không phải đổi từ UTC. */
export function localMoment(instant: Date, timezone: string, time: string): string {
  return `${time} ngày ${formatDateVi(localDateKey(instant, timezone))}`;
}

const REASSURING = /\b(binh thuong|on dinh|khoe manh|khong co gi dang lo|yen tam)\b/;
const HEDGED = /\b(khong|chua)\b[^.?!]{0,60}\b(ket luan|khang dinh|danh gia|biet|the noi|du)\b/;

/**
 * Model đôi khi viết "nhịp tim bình thường". Đó là kết luận y khoa mà cảm biến
 * chưa hiệu chuẩn không cho phép. Bỏ hẳn câu đó, không thay chữ giữa câu.
 */
export function dropReassuringClaims(text: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter((part) => {
    const plain = normalizeQuestion(part);
    return !REASSURING.test(plain) || HEDGED.test(plain);
  });
  if (kept.length === sentences.length) return text;
  return [...kept, 'Số đo này không đủ để kết luận sức khỏe có bình thường hay không.'].join(' ');
}
