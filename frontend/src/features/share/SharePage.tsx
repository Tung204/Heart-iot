import { useEffect, useRef, useState } from 'react';
import type { ComponentProps, FormEvent, KeyboardEvent, ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { DEFAULT_CARE_PERMISSIONS, normalizeCarePermissions } from '@heart-iot/contracts';
import type { CareLinkSummary, InvitationCreated } from '@heart-iot/contracts/care';
import {
  createInvitationSchema,
  describePermissionAsk,
  grantAsk,
} from '@heart-iot/contracts/care';
import { Alert } from '../../components/Alert';
import { Button, ButtonLink } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageLoader } from '../../components/PageLoader';
import { PageHeader } from '../../components/PageHeader';
import { StatusPill } from '../../components/StatusPill';
import { TextField } from '../../components/Field';
import { formatDateTime } from '../../lib/format';
import { getApiErrorMessage } from '../../lib/api';
import { queryKeys } from '../../lib/query';
import { zodFieldErrorMap } from '../../lib/validation';
import { SubjectContextLine } from '../subjects/SubjectSwitcher';
import { useSubjects } from '../subjects/useSubjects';
import { EmergencyContactsSection } from '../contacts/EmergencyContactsSection';
import { CarePermissionFields } from './CarePermissionFields';
import { EditPermissions } from './EditPermissions';
import { MyAccess } from './MyAccess';
import { describePermissions } from './permissions';
import {
  cancelInvitation,
  createInvitation,
  decidePermissionRequest,
  fetchCareLinks,
  fetchInvitations,
  fetchPermissionRequests,
  revokeCareLink,
  updateCareLink,
  updateInvitation,
} from './api';
import '../../styles/people.css';
import './share.css';

const INVITATION_STATUS_LABELS = {
  pending: 'Đang chờ chấp nhận',
  accepted: 'Đã chấp nhận',
  expired: 'Đã hết hạn',
  revoked: 'Đã hủy',
} as const;

/**
 * /app/subjects/:id/share — quản lý chia sẻ (chỉ chủ hồ sơ):
 * - Xác minh owner TRƯỚC khi gọi invitations/care-links: người thân chỉ thấy quyền của
 *   mình và form xin thêm (`MyAccess`), không có request owner-only nào được gửi.
 * - Mời người thân qua email + nhóm quyền độc lập + hạn; `acceptUrl`/token chỉ
 *   hiển thị MỘT LẦN ngay sau khi tạo, có nút ẩn và cảnh báo không xem lại được.
 * - Sửa quyền tại chỗ, giữ mốc chia sẻ; thu hồi quyền và hủy lời mời có xác nhận.
 * - `key` theo `:id` để đổi hồ sơ trên URL không mang token/form của hồ sơ cũ.
 */
export function SharePage() {
  const { id = '' } = useParams();
  return <SharePageContent key={id} subjectId={id} />;
}

function SharePageContent({ subjectId }: { subjectId: string }) {
  const queryClient = useQueryClient();
  const subjects = useSubjects();
  const subject = subjects.data?.find((item) => item.id === subjectId);
  const isOwner = subject?.role === 'owner';

  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [permissions, setPermissions] = useState(DEFAULT_CARE_PERMISSIONS);
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [fieldErrors, setFieldErrors] = useState<{
    fields: Record<string, string>;
    general: string[];
  }>({ fields: {}, general: [] });
  const [created, setCreated] = useState<InvitationCreated | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<{ id: string; text: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  /** Yêu cầu đang được duyệt trong form sửa quyền; null là chủ hồ sơ tự sửa. */
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  /** Câu báo kết quả nằm ngay trong dòng vừa thao tác. */
  const [rowNotice, setRowNotice] = useState<{ id: string; text: string } | null>(null);
  /** Nút “Sửa quyền” vẫn nằm đó khi form mở nên trả focus trực tiếp được. */
  const editButtonsRef = useRef(new Map<string, HTMLButtonElement>());
  /** Link cần focus lại khi nút “Thu hồi quyền” được mount lại sau khi huỷ. */
  const pendingFocusRef = useRef<string | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const inviteButtonRef = useRef<HTMLButtonElement | null>(null);
  const shareHeadingRef = useRef<HTMLHeadingElement | null>(null);

  // Owner gate: query chỉ chạy sau khi biết chắc người xem là chủ hồ sơ.
  const invitations = useQuery({
    queryKey: queryKeys.subjectInvitations(subjectId),
    queryFn: ({ signal }) => fetchInvitations(subjectId, signal),
    enabled: isOwner,
    staleTime: 15_000,
  });

  const careLinks = useQuery({
    queryKey: queryKeys.subjectCareLinks(subjectId),
    queryFn: ({ signal }) => fetchCareLinks(subjectId, signal),
    enabled: isOwner,
    staleTime: 15_000,
  });

  const requests = useQuery({
    queryKey: queryKeys.permissionRequests(subjectId),
    queryFn: ({ signal }) => fetchPermissionRequests(subjectId, signal),
    enabled: isOwner,
    staleTime: 15_000,
  });

  /** Heading của section liên hệ (section này còn dùng ở chi tiết cảnh báo). */
  const contactsHeading = () => document.getElementById('emergency-contacts-heading');

  // Xác nhận thu hồi mở ra thì focus vào “Hủy” (nhẹ nhất), để Escape dùng được ngay.
  useEffect(() => {
    if (revokingId) cancelButtonRef.current?.focus();
  }, [revokingId]);

  // Deep link `#contacts` phải đưa focus/scroll tới đúng heading liên hệ.
  useEffect(() => {
    if (!isOwner) return;
    if (window.location.hash !== '#contacts') return;
    contactsHeading()?.focus();
  }, [isOwner]);

  const create = useMutation({
    mutationFn: () =>
      createInvitation(subjectId, { email, permissions, expiresInHours }),
    onSuccess: (result) => {
      setCreated(result);
      setCopied(false);
      setCopyError(false);
      setEmail('');
      setFieldErrors({ fields: {}, general: [] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.subjectInvitations(subjectId) });
    },
  });

  const revoke = useMutation({
    mutationFn: ({ run }: { id: string; run: () => Promise<void>; done: string | null }) => run(),
    onSuccess: (_result, { id, done }) => {
      setRevokingId(null);
      setRevokeError(null);
      if (done) setRowNotice({ id, text: done });
      // Đường dẫn của lời mời vừa hủy không được nằm lại trên màn hình để gửi nhầm.
      setCreated((current) => (current?.invitation.id === id ? null : current));
      shareHeadingRef.current?.focus({ preventScroll: true });
    },
    onError: (error, { id }) => setRevokeError({ id, text: getApiErrorMessage(error) }),
    onSettled: () => refreshPeople(),
  });

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createInvitationSchema.safeParse({ email, permissions, expiresInHours });
    if (!parsed.success) {
      setFieldErrors(
        zodFieldErrorMap(parsed.error, { email, expiresInHours }, {
          email: (issue, value) => {
            if (String(value ?? '').trim() === '') return 'Vui lòng nhập email người được mời.';
            return 'Email chưa hợp lệ.';
          },
          expiresInHours: () => 'Hạn lời mời không hợp lệ (1–720 giờ).',
          historyDays: () => 'Số ngày lịch sử không hợp lệ (1–3650).',
        }),
      );
      return;
    }
    setFieldErrors({ fields: {}, general: [] });
    // Lời mời cũ (và token của nó) không còn hiệu lực hiển thị khi tạo lời mời mới.
    setCreated(null);
    create.mutate();
  };

  const closeInvite = () => {
    setInviteOpen(false);
    setFieldErrors({ fields: {}, general: [] });
    inviteButtonRef.current?.focus();
  };

  const cancelRevoke = (linkId: string) => {
    pendingFocusRef.current = linkId;
    setRevokingId(null);
    setRevokeError(null);
  };

  const closeEdit = (id: string) => {
    setEditingId(null);
    setReviewingId(null);
    (editButtonsRef.current.get(id) ?? shareHeadingRef.current)?.focus();
  };

  /** Lưu xong hay lỗi đều tải lại cả hai danh sách: lời mời có thể vừa được chấp nhận. */
  const refreshPeople = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.subjectCareLinks(subjectId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.subjectInvitations(subjectId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.permissionRequests(subjectId) }),
    ]);

  const decline = useMutation({
    mutationFn: ({ requestId }: { requestId: string; link: CareLinkSummary }) =>
      decidePermissionRequest(subjectId, requestId, { decision: 'decline' }),
    onSuccess: (_result, { link }) =>
      setRowNotice({
        id: link.id,
        text: `Đã từ chối. ${link.caregiver.displayName} sẽ được báo; quyền giữ nguyên.`,
      }),
    onError: (error, { link }) =>
      setRevokeError({ id: link.id, text: getApiErrorMessage(error) }),
    onSettled: () => refreshPeople(),
  });

  const editButton = (id: string, label: string) => (
    <Button
      ref={(element) => {
        if (element) editButtonsRef.current.set(id, element);
        else editButtonsRef.current.delete(id);
      }}
      variant="secondary"
      size="sm"
      aria-expanded={editingId === id}
      aria-label={label}
      onClick={() => {
        setRowNotice(null);
        setRevokeError(null);
        setReviewingId(null);
        setEditingId(editingId === id ? null : id);
      }}
    >
      Sửa quyền
    </Button>
  );

  /** Hai nút của một dòng: sửa quyền, và thu hồi/hủy có bước xác nhận tại chỗ. */
  const revokeControl = (
    id: string,
    action: {
      label: string;
      triggerName: string;
      groupName: string;
      question: ReactNode;
      confirm: string;
      pending: string;
      dismiss: string;
      done: string | null;
      run: () => Promise<void>;
      editName: string;
    },
  ) =>
    revokingId === id ? (
      <div
        className="people-confirm"
        role="group"
        aria-label={action.groupName}
        onKeyDown={handleRevokeKeyDown}
      >
        <p className="people-confirm__text">{action.question}</p>
        <div className="people-confirm__actions">
          <Button
            variant="danger"
            size="sm"
            disabled={revoke.isPending}
            onClick={() => revoke.mutate({ id, run: action.run, done: action.done })}
          >
            {revoke.isPending ? action.pending : action.confirm}
          </Button>
          <Button
            ref={cancelButtonRef}
            variant="subtle"
            size="sm"
            disabled={revoke.isPending}
            onClick={() => cancelRevoke(id)}
          >
            {action.dismiss}
          </Button>
        </div>
      </div>
    ) : (
      <>
        {editButton(id, action.editName)}
        <Button
          ref={(element) => {
            if (element && pendingFocusRef.current === id) {
              pendingFocusRef.current = null;
              element.focus();
            }
          }}
          variant="danger-quiet"
          size="sm"
          aria-label={action.triggerName}
          onClick={() => {
            setRevokeError(null);
            setRowNotice(null);
            setReviewingId(null);
            setEditingId(null);
            setRevokingId(id);
          }}
        >
          {action.label}
        </Button>
      </>
    );

  /** Form giữ nguyên khi lỗi, kể cả lúc dòng vừa đổi trạng thái, để người dùng đọc được lý do. */
  const editPanel = (
    id: string,
    form: Omit<ComponentProps<typeof EditPermissions>, 'id' | 'onClose'>,
  ) => (
    <>
      {rowNotice?.id === id ? (
        <p className="people-meta--strong" role="status">
          {rowNotice.text}
        </p>
      ) : null}
      {revokeError?.id === id ? <Alert tone="error">{revokeError.text}</Alert> : null}
      {editingId === id ? (
        <div>
          <EditPermissions
            // Chuyển giữa tự sửa và duyệt yêu cầu phải nạp lại giá trị điền sẵn.
            key={reviewingId ?? 'edit'}
            {...form}
            id={id}
            onClose={() => closeEdit(id)}
            onSave={async (next) => {
              try {
                await form.onSave(next);
              } finally {
                await refreshPeople();
              }
              setRowNotice({ id, text: 'Đã lưu quyền mới.' });
              closeEdit(id);
            }}
          />
        </div>
      ) : null}
    </>
  );

  /** Yêu cầu xin quyền hiện ngay trong dòng của người xin. */
  const requestNotice = (link: CareLinkSummary) => {
    const request = requests.data?.items.find((item) => item.careLinkId === link.id);
    if (!request || reviewingId === request.id) return null;
    const name = link.caregiver.displayName;
    return (
      <div className="people-confirm" role="group" aria-label={`Yêu cầu của ${name}`}>
        <p className="people-confirm__text">
          <strong>{name}</strong> xin thêm quyền: {describePermissionAsk(request.ask).join(', ')}.
        </p>
        {request.note ? <p className="people-confirm__text">Lời nhắn: “{request.note}”</p> : null}
        <div className="people-confirm__actions">
          <Button
            size="sm"
            disabled={decline.isPending}
            onClick={() => {
              setRowNotice(null);
              setRevokeError(null);
              setRevokingId(null);
              setReviewingId(request.id);
              setEditingId(link.id);
            }}
          >
            Xem và cấp quyền
          </Button>
          <Button
            variant="subtle"
            size="sm"
            disabled={decline.isPending}
            onClick={() => decline.mutate({ requestId: request.id, link })}
          >
            {decline.isPending ? 'Đang gửi…' : 'Từ chối'}
          </Button>
        </div>
      </div>
    );
  };

  const linkForm = (link: CareLinkSummary) => {
    const name = link.caregiver.displayName;
    const request = requests.data?.items.find((item) => item.id === reviewingId);
    const review = editingId === link.id && request ? request : null;
    return editPanel(link.id, {
      title: review ? `Cấp quyền cho ${name}` : `Sửa quyền của ${name}`,
      permissions: link.permissions,
      proposed: review
        ? grantAsk(normalizeCarePermissions(link.permissions), review.ask)
        : undefined,
      historyHint: `Dù chọn nhiều ngày hơn, người này vẫn không xem được dữ liệu trước ${formatDateTime(link.sharedFrom)}.`,
      alertsOffWarning: `Lưu xong, ${name} sẽ không được báo khi có ngã hoặc SOS nữa.`,
      effect: review
        ? `Đã chọn sẵn các quyền ${name} xin; bỏ chọn quyền bạn không muốn cấp. Có hiệu lực ngay khi lưu.`
        : 'Có hiệu lực ngay. Tệp họ đã tải về vẫn còn.',
      onSave: (next) =>
        review
          ? decidePermissionRequest(subjectId, review.id, {
              decision: 'approve',
              permissions: next,
            })
          : updateCareLink(subjectId, link.id, { permissions: next }),
    });
  };

  const handleRevokeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || revoke.isPending) return;
    event.preventDefault();
    event.stopPropagation();
    if (revokingId) cancelRevoke(revokingId);
  };

  const copyAcceptUrl = () => {
    if (!created) return;
    if (!navigator.clipboard?.writeText) {
      setCopied(false);
      setCopyError(true);
      return;
    }
    void navigator.clipboard
      .writeText(created.acceptUrl)
      .then(() => {
        setCopied(true);
        setCopyError(false);
      })
      .catch(() => {
        setCopied(false);
        setCopyError(true);
      });
  };

  const pageHeader = (pinned?: typeof subject) => (
    <PageHeader
      title="Người xem cùng"
      context={pinned ? <SubjectContextLine scope="pinned" subject={pinned} /> : undefined}
    />
  );

  if (subjects.isPending) {
    return (
      <div className="stack people-page">
        {pageHeader()}
        <PageLoader label="Đang tải…" />
      </div>
    );
  }
  if (subjects.isError) {
    return (
      <div className="stack people-page">
        {pageHeader()}
        <ErrorState
          headingLevel={2}
          title="Không tải được hồ sơ"
          message={getApiErrorMessage(subjects.error)}
          onRetry={() => void subjects.refetch()}
        />
      </div>
    );
  }
  if (!subject) {
    return (
      <div className="stack people-page">
        {pageHeader()}
        <EmptyState
          title="Không tìm thấy hồ sơ"
          description="Hồ sơ không tồn tại hoặc bạn không còn quyền truy cập."
          action={<ButtonLink to="/app/subjects">Về Gia đình</ButtonLink>}
        />
      </div>
    );
  }
  if (!isOwner) {
    return (
      <div className="stack people-page">
        <PageHeader
          title="Quyền của tôi"
          context={<SubjectContextLine scope="pinned" subject={subject} />}
        />
        <MyAccess subject={subject} />
        <p>
          <ButtonLink to="/app/subjects" variant="subtle" size="sm">
            ← Gia đình
          </ButtonLink>
        </p>
      </div>
    );
  }

  return (
    <div className="stack people-page">
      {pageHeader(subject)}

<div className="columns">
      <section id="share" aria-labelledby="share-heading" className="share-block">
        <div className="share-block__head">
          <h2 id="share-heading" className="page-section__title" tabIndex={-1} ref={shareHeadingRef}>
            Ai đang xem cùng
          </h2>
          <Button
            ref={inviteButtonRef}
            variant={inviteOpen ? 'secondary' : 'primary'}
            aria-expanded={inviteOpen}
            aria-controls={inviteOpen ? 'invite-form' : undefined}
            onClick={() => (inviteOpen ? closeInvite() : setInviteOpen(true))}
          >
            {inviteOpen ? 'Đóng' : 'Mời người thân'}
          </Button>
        </div>

        {careLinks.isPending ? (
          <PageLoader label="Đang tải danh sách người thân…" />
        ) : careLinks.isError ? (
          <ErrorState
            headingLevel={3}
            title="Không tải được danh sách người thân"
            message={getApiErrorMessage(careLinks.error)}
            onRetry={() => void careLinks.refetch()}
          />
        ) : careLinks.data.items.length === 0 ? (
          <p className="people-meta">
            Chưa có ai. Mời con cháu để cùng nhận cảnh báo.
          </p>
        ) : (
          <ul className="people-list" aria-label="Người thân đang xem cùng">
            {careLinks.data.items.map((link) => (
              <li key={link.id} className="people-row">
                <div className="people-row__identity">
                  <p className="people-row__name">{link.caregiver.displayName}</p>
                  <p className="people-row__meta">
                    <span>{link.caregiver.email}</span>
                    {link.revokedAt ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>thu hồi {formatDateTime(link.revokedAt)}</span>
                      </>
                    ) : null}
                  </p>
                  <p className="people-row__meta">
                    <span>{describePermissions(link.permissions)}</span>
                  </p>
                </div>
                <div className="people-row__actions">
                  {link.status === 'active' ? (
                    revokeControl(link.id, {
                      label: 'Thu hồi quyền',
                      triggerName: `Thu hồi quyền của ${link.caregiver.displayName}`,
                      groupName: `Xác nhận thu hồi quyền của ${link.caregiver.displayName}`,
                      question: (
                        <>
                          Thu hồi quyền của <strong>{link.caregiver.displayName}</strong>? Họ không xem
                          được nữa ngay lập tức. Tệp họ đã tải về vẫn còn.
                        </>
                      ),
                      confirm: 'Xác nhận thu hồi',
                      pending: 'Đang thu hồi…',
                      dismiss: 'Hủy',
                      done: null,
                      run: () => revokeCareLink(subjectId, link.id),
                      editName: `Sửa quyền của ${link.caregiver.displayName}`,
                    })
                  ) : (
                    <StatusPill tone="neutral">Đã thu hồi</StatusPill>
                  )}
                </div>
                {link.status === 'active' ? requestNotice(link) : null}
                {linkForm(link)}
              </li>
            ))}
          </ul>
        )}

        {inviteOpen ? (
          <div id="invite-form" className="people-surface share-invite">
            <h3 className="people-surface__title">Mời người thân</h3>
            <form className="people-form" onSubmit={handleCreate} noValidate>
              <TextField
                id="invite-email"
                label="Email người được mời"
                type="email"
                required
                value={email}
                error={fieldErrors.fields.email}
                hint="Họ cần đăng ký bằng đúng email này."
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="off"
              />

              <CarePermissionFields
                idPrefix="invite"
                legend="Quyền của người được mời"
                person="người được mời"
                value={permissions}
                onChange={setPermissions}
                historyHint="Họ chỉ xem được từ lúc nhận lời mời."
                historyDaysError={fieldErrors.fields.historyDays}
              />

              <div className="field">
                <label className="field__label" htmlFor="invite-expires">
                  Lời mời dùng được trong (giờ)
                </label>
                <input
                  id="invite-expires"
                  className="field__input"
                  type="number"
                  min={1}
                  max={720}
                  value={expiresInHours}
                  onChange={(event) => setExpiresInHours(Number(event.target.value))}
                />
              </div>

              {create.isError ? (
                <Alert tone="error">{getApiErrorMessage(create.error)}</Alert>
              ) : null}

              <div className="people-form__actions">
                <Button type="submit" disabled={create.isPending}>
                  {create.isPending ? 'Đang tạo lời mời…' : 'Tạo lời mời'}
                </Button>
                <Button
                  variant="subtle"
                  type="button"
                  disabled={create.isPending}
                  onClick={closeInvite}
                >
                  Hủy
                </Button>
              </div>
            </form>
          </div>
        ) : null}

        {created ? (
          <Alert tone="success" title="Đã tạo lời mời" className="share-created">
            <p>
              Gửi đường dẫn dưới đây cho <strong>{created.invitation.email}</strong> qua Zalo hoặc
              tin nhắn. Ứng dụng không tự gửi.
            </p>
            <p className="share-created__url people-code">{created.acceptUrl}</p>
            <div className="people-actions">
              <Button variant="secondary" size="sm" onClick={copyAcceptUrl}>
                {copied ? 'Đã sao chép' : 'Sao chép'}
              </Button>
              <Button variant="subtle" size="sm" onClick={() => setCreated(null)}>
                Đã gửi, ẩn đi
              </Button>
            </div>
            {copyError ? (
              <p className="field__hint" role="status">
                Trình duyệt không cho sao chép tự động. Hãy tự chọn đường dẫn ở trên.
              </p>
            ) : null}
            <p className="field__hint">
              Chỉ hiện một lần. Mất thì tạo lời mời mới.
            </p>
          </Alert>
        ) : null}

        <h3 className="share-subhead">Lời mời đã gửi</h3>
        {invitations.isPending ? (
          <PageLoader label="Đang tải lời mời…" />
        ) : invitations.isError ? (
          <ErrorState
            headingLevel={3}
            title="Không tải được lời mời"
            message={getApiErrorMessage(invitations.error)}
            onRetry={() => void invitations.refetch()}
          />
        ) : invitations.data.items.length === 0 ? (
          <p className="people-meta">
            Chưa gửi lời mời nào.
          </p>
        ) : (
          <ul className="people-list" aria-label="Lời mời đã gửi">
            {invitations.data.items.map((invitation) => (
              <li key={invitation.id} className="people-row">
                <div className="people-row__identity">
                  <p className="people-row__name">{invitation.email}</p>
                  <p className="people-row__meta">
                    <span>{describePermissions(invitation.permissions)}</span>
                    <span aria-hidden="true">·</span>
                    <span>hết hạn {formatDateTime(invitation.expiresAt)}</span>
                  </p>
                </div>
                <div className="people-row__actions">
                  {invitation.status === 'pending'
                    ? revokeControl(invitation.id, {
                        label: 'Hủy lời mời',
                        triggerName: `Hủy lời mời gửi ${invitation.email}`,
                        groupName: `Xác nhận hủy lời mời gửi ${invitation.email}`,
                        question: (
                          <>
                            Hủy lời mời gửi <strong>{invitation.email}</strong>? Đường dẫn đã gửi
                            mất hiệu lực ngay. Muốn mời lại thì tạo lời mời mới.
                          </>
                        ),
                        confirm: 'Xác nhận hủy lời mời',
                        pending: 'Đang hủy…',
                        dismiss: 'Giữ lời mời',
                        done: 'Đã hủy lời mời. Đường dẫn đã gửi không còn dùng được.',
                        run: () => cancelInvitation(subjectId, invitation.id),
                        editName: `Sửa quyền trong lời mời gửi ${invitation.email}`,
                      })
                    : null}
                  <StatusPill
                    tone={
                      invitation.status === 'pending'
                        ? 'sand'
                        : invitation.status === 'accepted'
                          ? 'teal'
                          : 'neutral'
                    }
                  >
                    {INVITATION_STATUS_LABELS[invitation.status]}
                  </StatusPill>
                </div>
                {editPanel(invitation.id, {
                  title: `Sửa quyền trong lời mời gửi ${invitation.email}`,
                  permissions: invitation.permissions,
                  historyHint:
                    'Chỉ áp dụng cho dữ liệu đo; người này không xem được dữ liệu trước thời điểm họ chấp nhận.',
                  alertsOffWarning: `Khi tham gia, ${invitation.email} sẽ không được báo khi có ngã hoặc SOS.`,
                  effect:
                    'Đường dẫn đã gửi vẫn dùng được, hạn không đổi. Người được mời sẽ thấy quyền mới trước khi đồng ý.',
                  onSave: (next) =>
                    updateInvitation(subjectId, invitation.id, { permissions: next }),
                })}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div id="contacts" className="share-contacts">
        <EmergencyContactsSection subjectId={subjectId} />
      </div>
      </div>

      <p>
        <ButtonLink to="/app/subjects" variant="subtle" size="sm">
          ← Gia đình
        </ButtonLink>
      </p>
    </div>
  );
}
