import type { AIStatus, AttendanceAuditRecord, AttendanceCorrectionRequest, AttendanceRecord, DashboardData, Employee, Holiday, JobDescription, LeaveBalance, LeaveBalanceAdjustment, LeaveRequest, NotificationFeed, ProfileChangeRequest, ResumeScreenResult, User } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1';
export const TOKEN_KEY = 'antino_hrms_token';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.name = 'ApiError'; this.status = status; }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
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

async function requestBlob(path: string): Promise<Blob> {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let response: Response;
  try { response = await fetch(`${API_BASE}${path}`, { headers }); }
  catch { throw new ApiError('Cannot reach the HRMS API. Check that the backend is running.', 0); }
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try { const body = await response.json(); message = body.detail ?? message; } catch { /* empty response */ }
    if (response.status === 401) { localStorage.removeItem(TOKEN_KEY); window.dispatchEvent(new Event('hrms:unauthorized')); }
    throw new ApiError(message, response.status);
  }
  return response.blob();
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });
export const api = {
  login: (email: string, password: string) => request<{ access_token: string; user: User }>('/auth/login', json('POST', { email, password })),
  me: () => request<User>('/auth/me'),
  logout: () => request<{ message: string }>('/auth/logout', json('POST')),
  updateProfile: (phone: string) => request<User>('/auth/profile', json('PATCH', { phone })),
  changePassword: (current_password: string, new_password: string) => request<{ message: string }>('/auth/change-password', json('POST', { current_password, new_password })),
  dashboard: () => request<DashboardData>('/dashboard'),
  employees: (q = '', active: boolean | null = true, page = 1, limit = 200) => request<{ items: Employee[]; total: number }>(`/employees?q=${encodeURIComponent(q)}&page=${page}&limit=${limit}${active === null ? '' : `&active=${active}`}`),
  createEmployee: (data: Record<string, unknown>) => request<Employee & { temporary_password: string; credential_email: string; credential_email_sent: boolean; credential_email_error: string | null }>('/employees', json('POST', data)),
  updateEmployee: (id: number, data: Record<string, unknown>) => request<Employee>(`/employees/${id}`, json('PATCH', data)),
  employee: (id: number) => request<Employee>(`/employees/${id}`),
  employeePhoto: (id: number) => requestBlob(`/employees/${id}/profile-photo`),
  uploadEmployeePhoto: (id: number, photo: File) => { const form = new FormData(); form.append('photo', photo); return request<{ has_profile_photo: boolean }>(`/employees/${id}/profile-photo`, { method: 'PUT', body: form }); },
  removeEmployeePhoto: (id: number) => request<{ has_profile_photo: boolean }>(`/employees/${id}/profile-photo`, json('DELETE')),
  resetEmployeePassword: (id: number) => request<{ name: string; email: string; temporary_password: string; credential_email: string; credential_email_sent: boolean; credential_email_error: string | null }>(`/employees/${id}/reset-password`, json('POST')),
  profileChangeRequests: (status?: string) => request<ProfileChangeRequest[]>(`/employees/profile-change-requests${status ? `?status=${status}` : ''}`),
  submitProfileChangeRequest: (data: { field_name: 'name' | 'date_of_birth'; requested_value: string; reason: string }) => request<ProfileChangeRequest>('/employees/profile-change-requests', json('POST', data)),
  reviewProfileChangeRequest: (id: number, action: 'approve' | 'reject', note = '') => request<ProfileChangeRequest>(`/employees/profile-change-requests/${id}/review`, json('POST', { action, note })),
  deactivateEmployee: (id: number) => request<Employee>(`/employees/${id}/deactivate`, json('POST')),
  activateEmployee: (id: number) => request<Employee>(`/employees/${id}/activate`, json('POST')),
  attendance: (month: string, page = 1, limit = 500) => request<{ items: AttendanceRecord[]; total: number }>(`/attendance?month=${month}&page=${page}&limit=${limit}`),
  markAttendance: (data: { employee_id: number; date: string; status: string; reason?: string }) => request<AttendanceRecord>('/attendance', json('PUT', data)),
  attendanceRequests: (status?: string) => request<AttendanceCorrectionRequest[]>(`/attendance/requests${status ? `?status=${status}` : ''}`),
  attendanceAudit: (month: string) => request<AttendanceAuditRecord[]>(`/attendance/audit?month=${month}`),
  requestAttendanceCorrection: (data: { date: string; status: string; reason: string }) => request<AttendanceCorrectionRequest>('/attendance/requests', json('POST', data)),
  reviewAttendanceRequest: (id: number, action: 'approve' | 'reject', note = '') => request<AttendanceCorrectionRequest>(`/attendance/requests/${id}/review`, json('POST', { action, note })),
  setManagerAttendanceUnavailable: (id: number, unavailable: boolean) => request<{ manager_id: number; attendance_unavailable: boolean }>(`/attendance/managers/${id}/availability`, json('PUT', { unavailable })),
  leaves: (status?: string) => request<LeaveRequest[]>(`/leaves${status ? `?status=${status}` : ''}`),
  balance: () => request<LeaveBalance>('/leaves/balance'),
  leaveBalances: () => request<LeaveBalance[]>('/leaves/balances'),
  leaveBalanceAdjustments: (employee_id?: number, year?: number) => request<LeaveBalanceAdjustment[]>(`/leaves/adjustments${employee_id ? `?employee_id=${employee_id}${year ? `&year=${year}` : ''}` : year ? `?year=${year}` : ''}`),
  adjustLeaveBalance: (data: { employee_id: number; leave_type: 'casual' | 'sick'; year: number; days: number; reason: string }) => request<LeaveBalanceAdjustment>('/leaves/adjustments', json('POST', data)),
  submitLeave: (data: { leave_type: string; start_date: string; end_date: string; reason: string }) => request<LeaveRequest>('/leaves', json('POST', data)),
  reviewLeave: (id: number, action: 'approve' | 'reject', note: string) => request<LeaveRequest>(`/leaves/${id}/${action}`, json('POST', { note })),
  cancelLeave: (id: number) => request<LeaveRequest>(`/leaves/${id}/cancel`, json('POST')),
  notifications: () => request<NotificationFeed>('/notifications'),
  markNotificationRead: (id: number) => request<{ message: string }>(`/notifications/${id}/read`, json('POST')),
  markAllNotificationsRead: () => request<{ message: string }>('/notifications/read-all', json('POST')),
  holidays: (year: number) => request<Holiday[]>(`/holidays?year=${year}`),
  addHoliday: (data: Holiday) => request<Holiday>('/holidays', json('POST', data)),
  deleteHoliday: (date: string) => request<{ message: string }>(`/holidays/${date}`, json('DELETE')),
  addHolidayRange: (data: { name: string; start_date: string; end_date: string }) => request<{ name: string; start_date: string; end_date: string; days: number }>('/holidays/range', json('POST', data)),
  deleteHolidayRange: (data: { name: string; start_date: string; end_date: string }) => request<{ message: string; days: number }>(`/holidays/range?start_date=${encodeURIComponent(data.start_date)}&end_date=${encodeURIComponent(data.end_date)}&name=${encodeURIComponent(data.name)}`, json('DELETE')),
  aiStatus: () => request<AIStatus>('/ai/status'),
  askPolicy: (question: string) => request<{ answer: string; citation: { page: number; section: string; quote: string } | null }>('/ai/policy/ask', json('POST', { question })),
  jobDescriptions: () => request<JobDescription[]>('/ai/job-descriptions'),
  screenResumes: (jobId: string, resumes: File[]) => {
    const form = new FormData();
    form.append('job_id', jobId);
    resumes.forEach(file => form.append('resumes', file));
    return request<{ job_id: string; job_title: string; results: ResumeScreenResult[] }>('/ai/resumes/screen', { method: 'POST', body: form });
  },
  sendResumeSelectionEmail: (data: { candidate_name: string; candidate_email: string; job_title: string; ats_score: number }) =>
    request<{ sent: boolean }>('/ai/resumes/selection-email', json('POST', data)),
};
