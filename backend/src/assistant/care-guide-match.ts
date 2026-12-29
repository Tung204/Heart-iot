import type { CareGuideId } from '@heart-iot/contracts/care-guides';
import { mentionsMonitoring, normalizeQuestion } from './assistant-question';

/**
 * Câu hỏi nào thuộc hướng dẫn chăm sóc nào (FR-23). Hàm thuần, không gọi model.
 * Chữ đã bỏ dấu; riêng "tê" giữ thành "tee" để "tê tay" không bị hiểu là "té".
 */
const plain = (question: string) =>
  normalizeQuestion(question.normalize('NFC').replace(/tê(?![\p{L}])/giu, 'tee'));

/**
 * Trả lời trước mọi bước khác, kể cả bước từ chối chẩn đoán: người hỏi có thể đang cần ngay,
 * và nội dung chỉ là gọi 115 hoặc hỏi dược sĩ, không kết luận bệnh.
 */
const JUST_FELL = /\b(vua|moi)( moi| bi)* (nga|te)\b/;
const FIRST: ReadonlyArray<[CareGuideId, RegExp]> = [
  ['dot-quy', /\b(dot quy|tai bien|meo mieng|meo mat|noi ngong|liet nua|(tee?|yeu|liet)( bai)? (mot|nua|1) (ben|nguoi|tay|chan))\b/],
  ['dau-nguc', /\b((dau|tuc|nhoi|that)( o| that| nhoi)? (nguc|tim)|kho tho|nhoi mau|con dau tim)\b/],
  ['sau-nga', JUST_FELL],
  ['sau-nga', /\b(vua|bi|moi|dang)\b.{0,12}\b(nga|te)\b.{0,40}\b(lam (gi|sao)|the nao|xu ly|xu tri|do day|dung day|dau|phai)\b|\b(lam gi|lam sao|xu ly|xu tri|so cuu|cach do)\b.{0,30}\b(nga|te)\b(?! (gay|nua))|\bdo\b.{0,20}\b(bi nga|nga day)\b/],
  ['quen-thuoc', /\b(quen|lo|sot)\b.{0,12}\b(thuoc|lieu)\b.{0,40}\b(lam (gi|sao)|the nao|co sao|uong bu|bu|xu ly|phai)\b|\buong bu\b|\b(lam gi|lam sao|xu ly)\b.{0,20}\bquen\b.{0,12}\b(thuoc|lieu)\b/],
];

/** Câu xin chỉ cách làm, không phải hỏi số liệu của người đang theo dõi. */
const HOW =
  /\b(lam sao|lam gi|lam the nao|the nao (de|la|cho|thi)|the nao$|cach|co nen|nen|phong|phong ngua|phong tranh|tranh|xu ly|xu tri|huong dan|meo|giup|dau hieu|bao nhieu (la|thi)|luu y|can gi|nhu the nao)\b/;
/** Hỏi chuyện đã xảy ra của người đang theo dõi, hoặc hỏi cách dùng ứng dụng. */
const ABOUT_DATA =
  /\b(hom nay|hom qua|dem qua|toi qua|sang nay|chieu nay|toi nay|tuan (nay|qua|truoc)|thang (nay|qua|truoc)|\d+ ?(ngay|tuan)( qua| gan| nay)|may lan|bao nhieu lan|gan nhat|lan cuoi|da .{1,30} chua|chua$|cach xem|xem .{0,20}o dau)\b/;

const TOPICS: ReadonlyArray<[CareGuideId, RegExp]> = [
  ['phong-nga', /\b(nga|te|truot|truot chan|vap)\b/],
  ['do-huyet-ap', /\b(do|may do)\b.{0,12}\bhuyet ap\b|\bhuyet ap\b.{0,20}\bdo\b/],
  ['nhip-tim', /\bnhip tim\b.{0,30}\b(bao nhieu (la|thi)|binh thuong la|luc nghi|nhu the nao la)\b|\b(do|dem|bat)\b.{0,10}\b(nhip tim|mach)\b/],
  ['cat-thuoc', /\b(cat|bao quan|de|giu|bo|vut)\b.{0,12}\bthuoc\b.{0,30}\b(o dau|dau|the nao|sao|cach|tu lanh|nha tam|het han|cu|thua)\b|\b(bao quan|cat giu|cach (cat|giu|bo|vut)) thuoc\b|\bthuoc (het han|thua|cu)\b/],
  ['nhieu-thuoc', /\b(nhieu|may|bao nhieu) (loai )?thuoc\b|\bquan ly thuoc\b|\bchia thuoc\b|\b(lon|nham) thuoc\b|\buong (dung|nham|lon) thuoc\b|\b(khoi|dung|do|hay) quen (uong )?thuoc\b/],
  ['chong-mat', /\b(chong mat|hoa mat|xay xam|choang vang|tut huyet ap|huyet ap thap)\b/],
  ['nang-nong', /\b(nang nong|say nang|soc nhiet|troi nong|troi nang|say nong)\b/],
  ['mat-nuoc', /\b(uong (du |them |nhieu |it |bao nhieu )?nuoc|mat nuoc|thieu nuoc|luoi uong nuoc)\b/],
  ['giac-ngu', /\b(ngu|mat ngu|kho ngu|thuc dem|thuc giac)\b/],
  ['van-dong', /\b(tap the duc|the duc|van dong|di bo|tap luyen|bai tap|tap gi|it di lai)\b/],
];
/** Chắc chắn là xin lời khuyên, đủ để nói "chưa có hướng dẫn" khi không khớp chủ đề nào. */
const ADVICE = /\b(lam sao|lam gi|cach|nen|phai lam|meo|phong tranh|phong ngua|xu ly|xu tri|huong dan|luu y)\b/;

/** Tên đã là câu hỏi cách làm, không cần thêm "làm sao", "cách"… */
const SELF_ASKING = /\b(chong mat khi dung|phong nga|cach|bao quan thuoc|thuoc het han|say nang|soc nhiet)\b/;

/** "Làm sao để bà khỏi bị ngã" là phòng ngã, không phải vừa ngã xong. */
const PREVENT_FALL = /\b(do|khoi|khong|dung|tranh|phong|han che|it|giam)( bi)? (nga|te)\b/;
const PREDICTION = /\b(nguy co|du doan|tien luong)\b/;

/** Hướng dẫn phải trả lời ngay, trước bước từ chối câu hỏi y khoa. */
export function urgentGuide(question: string): CareGuideId | null {
  const text = plain(question);
  if (PREDICTION.test(text)) return null;
  // "Tuần này bà bị ngã mấy lần?" hỏi số liệu; "bà vừa ngã, làm gì?" thì không.
  return FIRST.find(([id, pattern]) => pattern.test(text) && !(id === 'sau-nga' && pattern !== JUST_FELL && (ABOUT_DATA.test(text) || PREVENT_FALL.test(text))))?.[0] ?? null;
}

/** Có vẻ xin lời khuyên chăm sóc chung hay không; `guide` null khi chưa rõ là hướng dẫn nào. */
export function careQuestion(
  question: string,
): { guide: CareGuideId | null; aboutData?: boolean } | null {
  const text = plain(question);
  if (ABOUT_DATA.test(text) && !/\bnen\b/.test(text)) return null;
  if (!HOW.test(text) && !SELF_ASKING.test(text)) return null;
  const guide = TOPICS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
  if (guide) return { guide };
  if (!ADVICE.test(text)) return null;
  const aboutData = mentionsMonitoring(text);
  // Vừa xin cách làm vừa nhắc số liệu ("làm sao để bà đi nhiều hơn"): thử tìm hướng dẫn, không có thì về số liệu.
  return aboutData && !/\b(lam sao|lam cach nao|cach nao|lam gi)\b/.test(text) ? null : { guide: null, aboutData };
}
