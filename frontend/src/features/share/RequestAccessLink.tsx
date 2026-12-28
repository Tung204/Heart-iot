import { ButtonLink } from '../../components/Button';
import { useActiveSubject } from '../subjects/selection';
import { useSubjects } from '../subjects/useSubjects';

/** Lối đi từ mọi chỗ báo "chưa được chia sẻ" tới trang xin quyền của hồ sơ đang xem. */
export function RequestAccessLink() {
  const subjects = useSubjects();
  const subject = useActiveSubject(subjects.data);
  if (!subject || subject.role === 'owner') return null;
  return (
    <ButtonLink to={`/app/subjects/${subject.id}/share`} variant="secondary" size="sm">
      Xin quyền xem
    </ButtonLink>
  );
}
