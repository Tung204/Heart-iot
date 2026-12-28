import { Link, useLocation } from 'react-router-dom';

const GROUPS = {
  people: {
    label: 'Các trang gia đình',
    tabs: [
      { to: '/app/subjects', label: 'Người thân' },
      { to: '/app/devices', label: 'Vòng đeo' },
      { to: '/app/tasks', label: 'Sửa chữa' },
    ],
  },
} as const;

/** Tab liên kết giữa các trang cùng một mục điều hướng; thay cho link “quay lại” rải rác. */
export function SectionTabs({ group }: { group: keyof typeof GROUPS }) {
  const { pathname } = useLocation();
  const { label, tabs } = GROUPS[group];
  return (
    <nav className="segments section-tabs" aria-label={label}>
      {tabs.map((tab) => {
        const active = pathname === tab.to;
        return (
          <Link
            key={tab.to}
            to={tab.to}
            className={`segments__item${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
