import type { AIStatus, AttendanceRecord, DashboardData, Employee, Holiday, LeaveBalance, LeaveRequest, User } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1';
export const TOKEN_KEY = 'antino_hrms_token';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.name = 'ApiError'; this.status = status; }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let response: Response;
  try { response = await fetch(`${API_BASE}${path}`, { ...init, headers }); }
  catch { throw new ApiError('Cannot reach the HRMS API. Check that the backend is running.', 0); }
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try { const body = await response.json(); message = body.detail ?? message; } catch { /* empty response */ }
    if (response.status === 401) { localStorage.removeItem(TOKEN_KEY); window.dispatchEvent(new Event('hrms:unauthorized')); }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });
export const api = {
  login: (email: string, password: string) => request<{ access_token: string; user: User }>('/auth/login', json('POST', { email, password })),
  me: () => request<User>('/auth/me'),
  logout: () => request<{ message: string }>('/auth/logout', json('POST')),
  updateProfile: (phone: string) => request<User>('/auth/profile', json('PATCH', { phone })),
  dashboard: () => request<DashboardData>('/dashboard'),
  employees: (q = '', active: boolean | null = true) => request<{ items: Employee[]; total: number }>(`/employees?q=${encodeURIComponent(q)}${active === null ? '' : `&active=${active}`}`),
  createEmployee: (data: Record<string, unknown>) => request<Employee>('/employees', json('POST', data)),
  updateEmployee: (id: number, data: Record<string, unknown>) => request<Employee>(`/employees/${id}`, json('PATCH', data)),
  deactivateEmployee: (id: number) => request<Employee>(`/employees/${id}/deactivate`, json('POST')),
  activateEmployee: (id: number) => request<Employee>(`/employees/${id}/activate`, json('POST')),
  attendance: (month: string) => request<{ items: AttendanceRecord[]; total: number }>(`/attendance?month=${month}`),
  markAttendance: (data: { employee_id: number; date: string; status: string }) => request<AttendanceRecord>('/attendance', json('PUT', data)),
  leaves: (status?: string) => request<LeaveRequest[]>(`/leaves${status ? `?status=${status}` : ''}`),
  balance: () => request<LeaveBalance>('/leaves/balance'),
  submitLeave: (data: { leave_type: string; start_date: string; end_date: string; reason: string }) => request<LeaveRequest>('/leaves', json('POST', data)),
  reviewLeave: (id: number, action: 'approve' | 'reject', note: string) => request<LeaveRequest>(`/leaves/${id}/${action}`, json('POST', { note })),
  cancelLeave: (id: number) => request<LeaveRequest>(`/leaves/${id}/cancel`, json('POST')),
  holidays: (year: number) => request<Holiday[]>(`/holidays?year=${year}`),
  addHoliday: (data: Holiday) => request<Holiday>('/holidays', json('POST', data)),
  deleteHoliday: (date: string) => request<{ message: string }>(`/holidays/${date}`, json('DELETE')),
  aiStatus: () => request<AIStatus>('/ai/status'),
  askPolicy: (question: string) => request<{ answer: string; citation: { page: number; section: string; quote: string } | null }>('/ai/policy/ask', json('POST', { question })),
  screenResumes: () => request<{ results: Array<{ resume: string; requirements: Array<{ requirement: string; supported: boolean; evidence: string | null }> }> }>('/ai/resumes/screen', json('POST')),
};
