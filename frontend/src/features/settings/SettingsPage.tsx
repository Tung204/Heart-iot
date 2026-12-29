import { PageHeader } from '../../components/PageHeader';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { getApiErrorMessage } from '../../lib/api';
import { useMe } from '../auth/useAuth';
import { PasswordCard } from './PasswordCard';
import { ProfileCard } from './ProfileCard';
import { RecoveryCodeCard } from './RecoveryCodeCard';
import { PushCard } from '../push/PushCard';
import { SessionsCard } from './SessionsCard';
import { SettingRow } from './SettingRow';
import { useTextSize } from '../../lib/text-size';
import '../../styles/people.css';
import './settings.css';

function TextSizeRow() {
  const { size, setSize } = useTextSize();
  return (
    <SettingRow
      id="settings-text-size"
      title="Chữ lớn"
      summary={<p>Phóng to chữ và nút trên máy này.</p>}
      action={
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            aria-label="Chữ lớn"
            checked={size === 'large'}
            onChange={(event) => setSize(event.target.checked ? 'large' : 'default')}
          />
        </label>
      }
    />
  );
}

/**
 * /app/settings — Tài khoản (FR-01): mỗi mục một dòng, form chỉ mở khi bấm;
 * máy đang đăng nhập ở khung bên cạnh.
 * Không có subject context: tài khoản đăng nhập và người được theo dõi là hai
 * thực thể khác nhau. Không hiển thị dữ liệu sức khỏe ở đây.
 */
export function SettingsPage() {
  const me = useMe();

  if (me.isPending) {
    return (
      <div className="stack people-page">
        <PageHeader title="Tài khoản" />
        <PageLoader label="Đang tải thông tin tài khoản…" />
      </div>
    );
  }

  if (me.isError) {
    return (
      <div className="stack people-page">
        <PageHeader title="Tài khoản" />
        <ErrorState
          headingLevel={2}
          title="Không tải được thông tin tài khoản"
          message={getApiErrorMessage(
            me.error,
            'Không kết nối được máy chủ. Kiểm tra kết nối và thử lại.',
          )}
          onRetry={() => void me.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="stack people-page">
      <PageHeader title="Tài khoản" />

      <div className="settings-columns">
        <div className="panel settings-account">
          <ProfileCard user={me.data.user} />
          <PasswordCard />
          <RecoveryCodeCard />
          {me.data.user.role === 'admin' ? null : <PushCard />}
          <TextSizeRow />
        </div>
        <SessionsCard />
      </div>
    </div>
  );
}
