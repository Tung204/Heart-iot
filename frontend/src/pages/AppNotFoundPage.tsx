import { ButtonLink } from '../components/Button';
import { EmptyState } from '../components/EmptyState';

/** 404 trong khung ứng dụng — không lặp header/footer của trang công khai. */
export function AppNotFoundPage() {
  return (
    <EmptyState
      headingLevel={1}
      title="Không tìm thấy trang"
      description="Đường dẫn sai hoặc đã được chuyển đi."
      action={<ButtonLink to="/app">Về Hôm nay</ButtonLink>}
    />
  );
}
