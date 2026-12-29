import {
  careLinkListSchema,
  careLinkSummarySchema,
  invitationCreatedSchema,
  invitationListSchema,
  invitationSummarySchema,
  permissionRequestListSchema,
  permissionRequestSchema,
  publicInvitationSchema,
  createInvitationSchema,
  type CareLinkList,
  type CareLinkSummary,
  type CreateInvitationInput,
  type CreatePermissionRequestInput,
  type DecidePermissionRequestInput,
  type InvitationSummary,
  type UpdateCareLinkInput,
  type UpdateInvitationInput,
  type InvitationCreated,
  type InvitationList,
  type PermissionRequest,
  type PermissionRequestList,
  type PublicInvitation,
} from '@heart-iot/contracts/care';
import type { CarePermissions } from '@heart-iot/contracts';
import { apiRequest, parseResponse } from '../../lib/api';

/** GET /subjects/:id/invitations — lời mời của hồ sơ (chỉ chủ hồ sơ). */
export async function fetchInvitations(
  subjectId: string,
  signal?: AbortSignal,
): Promise<InvitationList> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/invitations`, { signal });
  return parseResponse(invitationListSchema, data);
}

/**
 * POST /subjects/:id/invitations — tạo lời mời.
 * `token` + `acceptUrl` chỉ trả đúng một lần trong kết quả này.
 */
export async function createInvitation(
  subjectId: string,
  input: CreateInvitationInput,
): Promise<InvitationCreated> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/invitations`, {
    method: 'POST',
    body: input,
  });
  return parseResponse(invitationCreatedSchema, data);
}

/** PATCH /subjects/:id/invitations/:invitationId — sửa quyền khi lời mời còn chờ. */
export async function updateInvitation(
  subjectId: string,
  invitationId: string,
  input: UpdateInvitationInput,
): Promise<InvitationSummary> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/invitations/${invitationId}`, {
    method: 'PATCH',
    body: input,
  });
  return parseResponse(invitationSummarySchema, data);
}

/** DELETE /subjects/:id/invitations/:invitationId — hủy lời mời đang chờ (204). */
export async function cancelInvitation(subjectId: string, invitationId: string): Promise<void> {
  await apiRequest<void>(`/subjects/${subjectId}/invitations/${invitationId}`, {
    method: 'DELETE',
  });
}

/** GET /subjects/:id/care-links — người thân đang/đã được chia sẻ (chỉ chủ hồ sơ). */
export async function fetchCareLinks(
  subjectId: string,
  signal?: AbortSignal,
): Promise<CareLinkList> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/care-links`, { signal });
  return parseResponse(careLinkListSchema, data);
}

/** PATCH /subjects/:id/care-links/:linkId — đổi quyền, giữ mốc chia sẻ (chỉ chủ hồ sơ). */
export async function updateCareLink(
  subjectId: string,
  linkId: string,
  input: UpdateCareLinkInput,
): Promise<CareLinkSummary> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/care-links/${linkId}`, {
    method: 'PATCH',
    body: input,
  });
  return parseResponse(careLinkSummarySchema, data);
}

/** DELETE /subjects/:id/care-links/:linkId — thu hồi quyền (204). */
export async function revokeCareLink(subjectId: string, linkId: string): Promise<void> {
  await apiRequest<void>(`/subjects/${subjectId}/care-links/${linkId}`, { method: 'DELETE' });
}

/** GET /subjects/:id/permission-requests — nội dung theo vai trò người gọi. */
export async function fetchPermissionRequests(
  subjectId: string,
  signal?: AbortSignal,
): Promise<PermissionRequestList> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/permission-requests`, { signal });
  return parseResponse(permissionRequestListSchema, data);
}

/** POST /subjects/:id/permission-requests — người thân xin thêm, chưa đổi quyền nào. */
export async function createPermissionRequest(
  subjectId: string,
  input: CreatePermissionRequestInput,
): Promise<PermissionRequest> {
  const data = await apiRequest<unknown>(`/subjects/${subjectId}/permission-requests`, {
    method: 'POST',
    body: input,
  });
  return parseResponse(permissionRequestSchema, data);
}

/** POST …/:requestId/decision — chủ hồ sơ cấp hoặc từ chối. */
export async function decidePermissionRequest(
  subjectId: string,
  requestId: string,
  input: DecidePermissionRequestInput,
): Promise<PermissionRequest> {
  const data = await apiRequest<unknown>(
    `/subjects/${subjectId}/permission-requests/${requestId}/decision`,
    { method: 'POST', body: input },
  );
  return parseResponse(permissionRequestSchema, data);
}

/** DELETE …/:requestId — người thân rút lại (204). */
export async function withdrawPermissionRequest(
  subjectId: string,
  requestId: string,
): Promise<void> {
  await apiRequest<void>(`/subjects/${subjectId}/permission-requests/${requestId}`, {
    method: 'DELETE',
  });
}

/** GET /invitations/:token — preview công khai (không có email người được mời). */
export async function fetchPublicInvitation(
  token: string,
  signal?: AbortSignal,
): Promise<PublicInvitation> {
  const data = await apiRequest<unknown>(`/invitations/${encodeURIComponent(token)}`, { signal });
  return parseResponse(publicInvitationSchema, data);
}

/** POST /invitations/:token/accept — kèm bộ quyền người được mời đã đọc trên màn hình. */
export async function acceptInvitation(
  token: string,
  expectedPermissions: CarePermissions,
): Promise<CareLinkSummary> {
  const data = await apiRequest<unknown>(`/invitations/${encodeURIComponent(token)}/accept`, {
    method: 'POST',
    body: { expectedPermissions },
  });
  return parseResponse(careLinkSummarySchema, data);
}

export { createInvitationSchema };
