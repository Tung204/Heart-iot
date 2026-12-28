/** Chỉ gợi ý phần mở đầu. Không chọn giờ, liều lượng hay gửi lệnh thay người dùng. */
const starters = [
  { label: 'Đi bộ', path: 'M14 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M5 12l2-4 5-1 3 4 4 1M12 7l-2 7 5 2 1 5M10 14l-2 5-4 2' },
  { label: 'Uống nước', path: 'M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12ZM9 14q0 3 3 3' },
  { label: 'Tái khám', path: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 3v4m8-4v4M3 10h18m-9 3v5m-2.5-2.5h5' },
];

export function ReminderStarters({ disabled, onChoose }: { disabled: boolean; onChoose: (prefix: string) => void }) {
  return (
    <div className="starters" role="group" aria-label="Điền nhanh việc cần nhắc">
      {starters.map(({ label, path }) => (
        <button type="button" key={label} disabled={disabled} onClick={() => onChoose(`Nhắc tôi ${label.toLowerCase()} lúc `)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9">
            <path d={path} />
          </svg>
          {label}
        </button>
      ))}
    </div>
  );
}
