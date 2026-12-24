export type Role = 'hr_admin' | 'manager' | 'employee';
export interface User {
  id: number; employee_no: string; email: string; name: string; role: Role;
  manager_id: number | null; manager_name: string | null; department: string;
  job_title: string; phone: string; join_date: string; is_active: boolean;
}
export interface Employee extends User {}
export interface AttendanceRecord { id: number; employee_id: number; employee_name: string; employee_no: string; date: string; status: 'present' | 'absent' | 'half_day' }
export interface LeaveRequest { id: number; employee_id: number; employee_name: string; employee_no: string; leave_type: 'casual' | 'sick'; start_date: string; end_date: string; days: number; reason: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; review_note: string; created_at: string }
export interface LeaveBalance { employee_id: number; year: number; casual: { entitlement: number; used: number; reserved: number; available: number }; sick: { entitlement: number; used: number; reserved: number; available: number } }
export interface DashboardData { date: string; headcount: number; today_attendance: Record<string, number>; pending_approvals: number; recent_leave: Array<{ id: number; employee_id: number; employee_name: string; leave_type: string; start_date: string; end_date: string; days: number; status: string }> }
export interface Holiday { date: string; name: string }
export interface AIStatus { provider_configured: boolean; policy_ready: boolean; resume_screening_ready: boolean; policy_available: boolean; resume_screening_available: boolean }
