export type Role = 'hr_admin' | 'manager' | 'employee';
export interface User {
  id: number; employee_no: string; email: string; name: string; role: Role;
  manager_id: number | null; manager_name: string | null; department: string;
  job_title: string; phone: string; personal_email?: string; residential_address?: string;
  emergency_contact_name?: string; emergency_contact_phone?: string; emergency_contact_relationship?: string;
  date_of_birth?: string | null; has_profile_photo: boolean;
  attendance_unavailable: boolean; join_date: string; is_active: boolean;
}
export interface Employee extends User {}
export interface AttendanceRecord { id: number; employee_id: number; employee_name: string; employee_no: string; date: string; status: 'present' | 'absent' | 'half_day'; marked_by?: number }
export interface AttendanceCorrectionRequest { id: number; employee_id: number; employee_name: string; employee_no: string; date: string; requested_status: 'present' | 'absent' | 'half_day'; reason: string; status: 'pending' | 'approved' | 'rejected'; assigned_to_id: number; assigned_to_name: string; assigned_to_role: Role; escalated_at: string | null; escalation_reason: string; reviewed_by_id: number | null; reviewed_by_name: string | null; reviewed_at: string | null; review_note: string; created_at: string }
export interface AttendanceAuditRecord { id: number; employee_name: string; date: string; old_status: string | null; new_status: string; changed_by: string; source: string; reason: string; created_at: string }
export interface LeaveRequest { id: number; employee_id: number; employee_name: string; employee_no: string; employee_role: Role; leave_type: 'casual' | 'sick'; start_date: string; end_date: string; days: number; reason: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; review_note: string; created_at: string }
export interface LeaveBalance { employee_id: number; year: number; casual: { entitlement: number; used: number; reserved: number; available: number }; sick: { entitlement: number; used: number; reserved: number; available: number } }
export interface DashboardData { date: string; headcount: number; today_attendance: Record<string, number>; pending_approvals: number; recent_leave: Array<{ id: number; employee_id: number; employee_name: string; leave_type: string; start_date: string; end_date: string; days: number; status: string }> }
export interface Holiday { date: string; name: string }
export interface AIStatus { provider_configured: boolean; policy_ready: boolean; resume_screening_ready: boolean; policy_available: boolean; resume_screening_available: boolean; smtp_configured: boolean }
export interface Notification { id: number; title: string; message: string; category: 'leave' | 'attendance' | string; target_url: string; is_read: boolean; created_at: string }
export interface NotificationFeed { items: Notification[]; unread_count: number }
export interface ProfileChangeRequest { id: number; employee_id: number; employee_name: string; employee_no: string; field_name: 'name' | 'date_of_birth'; requested_value: string; reason: string; status: 'pending' | 'approved' | 'rejected'; review_note: string; reviewed_by_name: string | null; reviewed_at: string | null; created_at: string }
export interface LeaveBalanceAdjustment { id: number; employee_id: number; employee_name: string; employee_no: string; leave_type: 'casual' | 'sick'; year: number; days: number; reason: string; adjusted_by_name: string; created_at: string }
export interface JobDescription { id: string; title: string }
export interface ResumeCandidateDetails { name: string | null; email: string | null; address: string | null; linkedin: string | null; github: string | null; phone: string | null }
export interface ResumeScreenResult { resume: string; resume_index: number; ats_score: number; llm_score: number; keyword_score: number; matched_keywords: string[]; total_keywords: number; qualifies: boolean; candidate: ResumeCandidateDetails; requirements: Array<{ requirement: string; supported: boolean; evidence: string | null }> }
