/**
 * Một ô nhập cho cả hỏi và đặt lịch: đoán câu thuộc loại nào để gọi đúng đường.
 * Chỉ quyết định nơi gửi; máy chủ vẫn kiểm quyền và nội dung như cũ.
 */
export type Intent = 'schedule' | 'ask';

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();

const COMMAND =
  /^((ban|hay|giup|nho|lam on|cho|toi|minh|em|con|muon|can|nua|tro ly|oi|de xuat|goi y),? )*(nhac|dat|tao|them|len|hen|xep)\b/;
const SUGGEST = /^(de xuat|goi y)\b.{0,20}\blich\b/;
const QUESTION =
  /\?\s*$|\b(chua|bao nhieu|the nao|ra sao|may lan|khi nao|luc nao|vi sao|tai sao|co on|dang mo|nhung gi|viec nao|viec gi)\b|\bco\b.*\bkhong\b/;
/** Đang có chuyện hoặc hỏi cách xử lý: luôn là hỏi, kể cả khi đang nói dở về lịch. */
const HELP =
  /\b(lam gi|lam sao|cach (?!ngay\b|\d)|xu ly|dot quy|dau nguc|tuc nguc|kho tho|meo mieng|bat tinh|co giat)(?=\b|$)|\b(vua|moi|bi)\b.{0,8}\b(nga|te)\b/;
const CLOCK = /\b\d{1,2} ?(h|g|gio|:|r)\d{0,2}\b|\b(sang|trua|chieu|toi) (mai|nay)\b/;

export function detectIntent(text: string, awaitingReply = false): Intent {
  const value = plain(text);
  if (COMMAND.test(value) || SUGGEST.test(value)) return 'schedule';
  if (HELP.test(value)) return 'ask';
  // Đang trao đổi dở về lịch ("8 giờ được không?") thì câu có giờ vẫn là nói tiếp.
  if (QUESTION.test(value)) return awaitingReply && CLOCK.test(value) ? 'schedule' : 'ask';
  if (awaitingReply || CLOCK.test(value) || /\bnhac\b/.test(value)) return 'schedule';
  return 'ask';
}

/** Câu hỏi về nhịp tim thì kèm biểu đồ của đúng khoảng được hỏi. */
export const wantsHeartChart = (question: string) => /nhip tim|bieu do|mach dap/.test(plain(question));

const PERSONAL =
  /^(ho (va )?ten|ho ten|ten benh nhan|benh nhan|nguoi benh|dia chi|dien thoai|sdt|so dt|dt|cccd|cmnd|the bhyt|so the|bhyt|ma bn|ma benh nhan|ngay sinh|nam sinh|tuoi|gioi tinh|chan doan|bac si|bs|don thuoc|toa thuoc|phong kham|benh vien|so y te|khoa)\b/;

/** Bỏ dòng nhận dạng và chẩn đoán trên đơn trước khi đưa vào ô nhập, vì chữ này sẽ gửi tới AI. */
export function prescriptionText(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => /[\p{L}\p{N}]{2}/u.test(line) && !PERSONAL.test(plain(line)))
    .join('\n')
    .slice(0, 1200);
}
export const PHOTO_PREFIX = 'Đề xuất lịch nhắc theo đơn này, chưa lưu:';
