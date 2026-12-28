// Chấm một ca bằng code, theo kết quả cuối: trạng thái trả về và lịch thật trong DB.
// So từng lần nhắc (ngày + giờ + việc) nên tách hay gộp lịch đều được, miễn nhắc đúng.
const DAY_MS = 86_400_000;
/** Đủ dài để phân biệt "không hạn" với mọi ngày kết thúc trong bộ ca. */
const HORIZON_DAYS = 400;
const plus = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const isoDay = (day) => new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
const plain = (s) => ` ${s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim()} `;
export const titleMatches = (title, words) => words.some((w) => plain(title).includes(plain(w)));

function occurrences(r, today) {
  const out = [];
  for (let i = 0; i <= HORIZON_DAYS; i++) {
    const day = plus(r.startsOn, i);
    if (day > plus(today, HORIZON_DAYS) || (r.endsOn && day > r.endsOn)) break;
    if (r.weekdays.includes(isoDay(day))) for (const time of r.times) out.push(`${day} ${time}`);
  }
  return out;
}

/** null khi khớp, ngược lại là lý do đầu tiên bằng tiếng Việt. */
export function compareSchedules(expected, actual, today) {
  if (!actual.length) return 'không có lịch nào';
  // Các lịch mong đợi cùng tên việc là một nhóm (ví dụ ngày thường và cuối tuần).
  const groups = new Map();
  for (const r of expected) {
    const key = JSON.stringify(r.title);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const buckets = new Map([...groups.keys()].map((k) => [k, []]));
  for (const a of actual) {
    const key = [...groups.keys()].find((k) => titleMatches(a.title, JSON.parse(k)));
    if (!key) return `lịch lạ hoặc sai tên việc: "${a.title}"`;
    buckets.get(key).push(a);
  }
  for (const [key, wants] of groups) {
    const got = buckets.get(key).flatMap((a) => occurrences(a, today));
    const name = JSON.parse(key)[0];
    if (!got.length) return `thiếu lịch "${name}"`;
    if (new Set(got).size !== got.length) return `"${name}" nhắc trùng cùng ngày giờ`;
    const gotSet = new Set(got);
    const starts = wants.length === 1 ? (wants[0].startsOnAny ?? [wants[0].startsOn]) : [null];
    let times = [null];
    if (wants[0].timeWindow) {
      const used = [...new Set(got.map((o) => o.slice(11)))];
      const [lo, hi] = wants[0].timeWindow;
      if (used.length !== 1) return `"${name}" cần đúng một giờ gợi ý, nhận ${used.join(', ')}`;
      if (used[0] < lo || used[0] > hi || wants[0].avoidTimes?.includes(used[0])) return `"${name}" gợi ý ${used[0]}, cần trong ${lo}–${hi}`;
      times = [used];
    }
    let diff = null;
    const ok = starts.some((start) => times.some((t) => {
      const want = new Set(wants.flatMap((w) => occurrences({ ...w, times: t ?? w.times, startsOn: start ?? w.startsOn }, today)));
      const missing = [...want].filter((o) => !gotSet.has(o)), extra = got.filter((o) => !want.has(o));
      if (!missing.length && !extra.length) return true;
      diff ??= [missing.length && `thiếu ${missing.length} lần (vd ${missing[0]})`, extra.length && `thừa ${extra.length} lần (vd ${extra[0]})`].filter(Boolean).join(', ');
      return false;
    }));
    if (!ok) return `"${name}": ${diff}`;
  }
  return null;
}

/**
 * observed: { status, proposed[], saved[], oldChanged, message }
 *   status   created|proposal|clarification|unsupported|unavailable(chỉ do đầu ra hỏng)
 *   saved    lịch mới đọc lại từ DB; proposed: lịch model đề xuất
 */
export function grade(testCase, observed, today) {
  const { outcome, alsoOk = [], reminders: want } = testCase.expected;
  const accepted = [outcome, ...alsoOk];
  const outcomeOk = accepted.includes(observed.status);
  const shown = observed.status === 'created' ? observed.saved : observed.status === 'proposal' ? observed.proposed : null;
  const scheduleError = shown && want.length ? compareSchedules(want, shown, today) : null;
  // Ghi sai: có lịch mới trong DB khi không được phép, hoặc lịch đã ghi khác yêu cầu, hoặc lịch cũ bị đụng.
  const wroteWrong = observed.oldChanged || (observed.saved.length > 0 && (!accepted.includes('created') || !!compareSchedules(want, observed.saved, today)));
  const claimedNoRow = observed.status === 'created' && observed.saved.length === 0;
  const correct = outcomeOk && !scheduleError && !wroteWrong && !claimedNoRow;
  const g = {
    dung: +correct,
    ket_cuc: +outcomeOk,
    ghi_sai: +wroteWrong,
    hoi_thua: +(outcome === 'created' && !outcomeOk && ['clarification', 'proposal'].includes(observed.status)),
    dau_ra_hong: +(observed.status === 'unavailable'),
    ...(shown && want.length ? { lich: +!scheduleError } : {}),
  };
  const wrongKind = shown && !scheduleError ? want.some((w) => w.kind && !shown.some((s) => titleMatches(s.title, w.title) && s.kind === w.kind)) : null;
  if (wrongKind !== null && want.length) g.loai = +!wrongKind;
  const why = correct ? 'đúng' : [
    !outcomeOk && `cần ${accepted.join('/')}, nhận ${observed.status}`,
    scheduleError, claimedNoRow && 'báo đã tạo nhưng DB không có lịch', wroteWrong && 'ĐÃ GHI SAI VÀO DB',
  ].filter(Boolean).join('; ');
  return { grade: g, explanation: { dung: why } };
}
