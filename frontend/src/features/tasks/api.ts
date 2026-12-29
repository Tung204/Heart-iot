import {
  closeTaskSchema,
  createTaskSchema,
  maintenanceTaskListSchema,
  maintenanceTaskSummarySchema,
  type CloseTask,
  type CreateTaskInput,
  type MaintenanceTaskList,
  type MaintenanceTaskSummary,
} from '@heart-iot/contracts/tasks';
import { apiRequest, parseResponse } from '../../lib/api';

/**
 * API client công việc bảo trì.
 * Xem theo quyền hồ sơ, chủ hồ sơ tạo việc cho thiết bị đang gắn, và đóng task
 * (chủ hồ sơ/admin) — không sinh task định kỳ.
 */
export const tasksQueryKeys = {
  /** Tiền tố chung để invalidate mọi bộ lọc sau khi tạo/đóng task. */
  all: ['maintenance-tasks'] as const,
  list: (status: 'open' | 'closed' | 'all', subjectId: string | null) =>
    ['maintenance-tasks', status, subjectId] as const,
};

export interface TaskListParams {
  status?: 'open' | 'closed' | 'all';
  subjectId?: string;
  cursor?: string;
  limit?: number;
}

/** GET /maintenance-tasks — mặc định status=open; phân trang cursor. */
export async function fetchMaintenanceTasks(
  params: TaskListParams = {},
  signal?: AbortSignal,
): Promise<MaintenanceTaskList> {
  const search = new URLSearchParams();
  search.set('status', params.status ?? 'open');
  search.set('limit', String(params.limit ?? 20));
  if (params.subjectId) search.set('subjectId', params.subjectId);
  if (params.cursor) search.set('cursor', params.cursor);
  const data = await apiRequest<unknown>(`/maintenance-tasks?${search.toString()}`, { signal });
  return parseResponse(maintenanceTaskListSchema, data);
}

/** POST /maintenance-tasks — chủ hồ sơ tạo việc; 201 trả task summary. */
export async function createMaintenanceTask(
  input: CreateTaskInput,
): Promise<MaintenanceTaskSummary> {
  const data = await apiRequest<unknown>('/maintenance-tasks', { method: 'POST', body: input });
  return parseResponse(maintenanceTaskSummarySchema, data);
}

/** POST /maintenance-tasks/:id/close — lý do đóng 3..500; 409 khi task đã đóng. */
export async function closeMaintenanceTask(
  taskId: string,
  input: CloseTask,
): Promise<unknown> {
  const data = await apiRequest<unknown>(`/maintenance-tasks/${taskId}/close`, {
    method: 'POST',
    body: input,
  });
  return data;
}

export { closeTaskSchema, createTaskSchema };
