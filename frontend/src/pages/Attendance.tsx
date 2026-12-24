import { AlertTriangle, ChevronLeft, ChevronRight, ClipboardCheck, Plus, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { AttendanceCorrectionRequest, AttendanceRecord, Employee } from '../types';
import { Badge, Button, Card, EmptyState, ErrorMessage, Loading, PageHeading } from '../components/ui';

const monthString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const dateString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const statusTone = (status: string) => status === 'present' || status === 'approved' ? 'green' as const : status === 'absent' || status === 'rejected' ? 'red' as const : 'amber' as const;
const joinCycleFor = (person: Employee, referenceDate: Date) => {
  const joined = new Date(`${person.join_date}T12:00:00`);
  const joinDay = joined.getDate();
  const cycleStartForMonth = (year: number, month: number) => {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(joinDay, lastDay), 12);
  };
  let start = cycleStartForMonth(referenceDate.getFullYear(), referenceDate.getMonth());
  if (start > referenceDate) start = cycleStartForMonth(referenceDate.getFullYear(), referenceDate.getMonth() - 1);
  if (joined > start) start = joined;
  const nextStart = cycleStartForMonth(start.getFullYear(), start.getMonth() + 1);
  const end = new Date(nextStart);
  end.setDate(end.getDate() - 1);
  return { start: dateString(start), end: dateString(end) };
};

async function loadAllAttendance(month: string): Promise<AttendanceRecord[]> {
  const pageSize = 500;
  const firstPage = await api.attendance(month, 1, pageSize);
  const pageCount = Math.ceil(firstPage.total / pageSize);
  if (pageCount <= 1) return firstPage.items;
  const otherPages = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) => api.attendance(month, index + 2, pageSize)),
  );
  return [firstPage, ...otherPages].flatMap(page => page.items);
}

async function loadAllEmployees(active: boolean | null): Promise<Employee[]> {
  const pageSize = 200;
  const firstPage = await api.employees('', active, 1, pageSize);
  const pageCount = Math.ceil(firstPage.total / pageSize);
  if (pageCount <= 1) return firstPage.items;
  const otherPages = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) => api.employees('', active, index + 2, pageSize)),
  );
  return [firstPage, ...otherPages].flatMap(page => page.items);
}

export default function Attendance() {
  const { user } = useAuth();
  const [month, setMonth] = useState(new Date());
  const [rows, setRows] = useState<AttendanceRecord[]>([]);
  const [todayRows, setTodayRows] = useState<AttendanceRecord[]>([]);
  const [cycleRows, setCycleRows] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [requests, setRequests] = useState<AttendanceCorrectionRequest[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [selectedProfile, setSelectedProfile] = useState<Employee | null>(null);
  const [busy, setBusy] = useState(false);
  const [availabilityBusy, setAvailabilityBusy] = useState<number | null>(null);
  const key = monthString(month);
  const now = new Date();
  const currentMonthKey = monthString(now);
  const todayKey = dateString(now);
  const cycleReferenceDate = new Date(month.getFullYear(), month.getMonth(), Math.min(now.getDate(), new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()), 12);
  const cycleMonthKeys = [
    monthString(new Date(month.getFullYear(), month.getMonth() - 1, 1)),
    key,
    monthString(new Date(month.getFullYear(), month.getMonth() + 1, 1)),
  ];
  const canManage = user?.role === 'hr_admin' || user?.role === 'manager';
  const canRequest = user?.role === 'employee' || user?.role === 'manager';

  async function load() {
    setLoading(true);
    setError('');
    try {
      const peoplePromise = loadAllEmployees(user?.role === 'hr_admin' ? null : true);
      const attendanceMonthKeys = [...new Set([...cycleMonthKeys, currentMonthKey])];
      const [attendanceMonthResults, people, correctionRequests] = await Promise.all([
        Promise.all(attendanceMonthKeys.map(async monthKey => [monthKey, await loadAllAttendance(monthKey)] as const)),
        peoplePromise,
        api.attendanceRequests(),
      ]);
      const attendanceByMonth = new Map(attendanceMonthResults);
      const attendance = attendanceByMonth.get(key) ?? [];
      const currentAttendance = attendanceByMonth.get(currentMonthKey) ?? [];
      setRows(attendance);
      setTodayRows(currentAttendance);
      setCycleRows(cycleMonthKeys.flatMap(monthKey => attendanceByMonth.get(monthKey) ?? []));
      setEmployees(people);
      setRequests(correctionRequests);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load attendance.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [key, user?.role]);

  const validRows = rows.filter(row => {
    const employee = employees.find(person => person.id === row.employee_id);
    return !employee || row.date >= employee.join_date;
  });
  const counts = validRows.reduce<Record<string, number>>((all, row) => {
    all[row.status] = (all[row.status] ?? 0) + 1;
    return all;
  }, {});
  const markableEmployees = employees.filter(person => person.is_active && person.role !== 'hr_admin' && (
    user?.role === 'hr_admin' || (user?.role === 'manager' && !user.attendance_unavailable && person.role === 'employee' && person.manager_id === user.id)
  ));

  function canMarkPerson(person: Employee | undefined) {
    if (!person || person.role === 'hr_admin' || !person.is_active) return false;
    if (user?.role === 'hr_admin') return true;
    return user?.role === 'manager' && !user.attendance_unavailable && person.role === 'employee' && person.manager_id === user.id;
  }

  async function setStatus(employee: Employee, date: string, status: string) {
    try {
      await api.markAttendance({ employee_id: employee.id, date, status });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not mark attendance.');
    }
  }

  async function submitMark(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await api.markAttendance({
        employee_id: Number(form.get('employee_id')),
        date: String(form.get('date')),
        status: String(form.get('status')),
        reason: String(form.get('reason') ?? ''),
      });
      setShowForm(false);
      setSelectedEmployeeId('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not mark attendance.');
    } finally {
      setBusy(false);
    }
  }

  async function submitCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await api.requestAttendanceCorrection({ date: String(form.get('date')), status: String(form.get('status')), reason: String(form.get('reason')) });
      formElement.reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not request an attendance correction.');
    } finally {
      setBusy(false);
    }
  }

  async function review(request: AttendanceCorrectionRequest, action: 'approve' | 'reject') {
    let note = '';
    if (action === 'reject') {
      const entered = window.prompt('Add a note for this rejection:');
      if (entered === null) return;
      note = entered.trim();
    }
    setError('');
    try {
      await api.reviewAttendanceRequest(request.id, action, note);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not review the attendance request.');
    }
  }

  async function toggleManagerAvailability(manager: Employee) {
    setAvailabilityBusy(manager.id);
    setError('');
    try {
      await api.setManagerAttendanceUnavailable(manager.id, !manager.attendance_unavailable);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update manager availability.');
    } finally {
      setAvailabilityBusy(null);
    }
  }

  const heading = user?.role === 'hr_admin'
    ? 'HR marks manager attendance and can override any record.'
    : user?.role === 'manager'
      ? user.attendance_unavailable ? 'Your team attendance is currently routed to HR.' : 'Mark attendance for your direct reports; HR handles manager attendance.'
      : 'Submit a correction request for your own attendance. Your manager or HR will review it.';

  function renderHrAttendanceGroup(title: string, people: Employee[]) {
    return <Card className="table-card hr-attendance-group"><div className="table-toolbar"><div className="table-title"><span className="toolbar-icon"><ClipboardCheck size={17} /></span><div><strong>{title}</strong><span>{people.length} people</span></div></div></div>{people.length ? <div className="table-scroll"><table><thead><tr><th>Person</th><th>Joining-date cycle</th><th>Today</th><th>Present days</th><th>Attendance rate</th></tr></thead><tbody>{people.map(person => { const cycle = joinCycleFor(person, cycleReferenceDate); const cycleReferenceKey = dateString(cycleReferenceDate); const cycleStarted = person.join_date <= cycleReferenceKey && cycle.start <= cycleReferenceKey; const todayStatus = person.join_date <= todayKey ? todayRows.find(row => row.employee_id === person.id && row.date === todayKey)?.status : undefined; const cycleRecords = cycleStarted ? cycleRows.filter(row => row.employee_id === person.id && row.date >= cycle.start && row.date <= cycle.end) : []; const markedDays = cycleRecords.length; const presentDays = cycleRecords.reduce((total, row) => total + (row.status === 'present' ? 1 : row.status === 'half_day' ? 0.5 : 0), 0); const rate = markedDays ? Math.round((presentDays / markedDays) * 100) : null; const periodStart = new Date(`${cycle.start}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); const periodEnd = new Date(`${cycle.end}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); return <tr key={person.id}><td><div className="person-cell"><span className={`person-avatar avatar-${person.id % 5}`}>{person.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span><div><button type="button" className="attendance-person-link" onClick={() => setSelectedProfile(person)}>{person.name}</button><span>{person.employee_no}</span></div></div></td><td>{cycleStarted ? `${periodStart} – ${periodEnd}` : 'Not started'}</td><td>{todayStatus ? <Badge tone={statusTone(todayStatus)}>{todayStatus.replace('_', ' ')}</Badge> : <Badge tone="neutral">Not marked</Badge>}</td><td><strong>{presentDays.toFixed(presentDays % 1 ? 1 : 0)} days</strong><span className="table-sub">of {markedDays} marked</span></td><td>{rate === null ? '—' : `${rate}%`}</td></tr>; })}</tbody></table></div> : <EmptyState title={`No ${title.toLowerCase()} found`} detail="People will appear here when they are added to the directory." />}</Card>;
  }

  return <>
    <PageHeading
      eyebrow="TIME & PRESENCE"
      title="Attendance"
      subtitle={heading}
      action={<div className="heading-actions">{canManage && <Button onClick={() => { setSelectedEmployeeId(''); setShowForm(true); }} disabled={!markableEmployees.length}><Plus size={16} /> Mark attendance</Button>}<div className="month-switch"><button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft size={18} /></button><strong>{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</strong><button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight size={18} /></button></div></div>}
    />
    {error && <ErrorMessage message={error} />}

    <div className="attendance-summary"><Card className="mini-stat"><span>Present records</span><strong>{counts.present ?? 0}</strong><i className="legend-dot dot-green" /></Card><Card className="mini-stat"><span>Half day records</span><strong>{counts.half_day ?? 0}</strong><i className="legend-dot dot-amber" /></Card><Card className="mini-stat"><span>Absent records</span><strong>{counts.absent ?? 0}</strong><i className="legend-dot dot-red" /></Card></div>

    {user?.role === 'hr_admin' && <><p className="attendance-rate-note">The month arrows change the register and each person’s joining-date cycle (for example, 25th–24th). Today’s status always reflects today. Half days count as 0.5 present days; rate is based on marked days.</p><div className="hr-attendance-groups">{renderHrAttendanceGroup('Manager attendance', employees.filter(person => person.role === 'manager'))}{renderHrAttendanceGroup('Employee attendance', employees.filter(person => person.role === 'employee'))}</div></>}

    {canRequest && <Card className="attendance-request-card"><div className="attendance-section-title"><div><span className="attendance-section-icon"><ClipboardCheck size={17} /></span><div><strong>Request an attendance correction</strong><p>Your manager handles employee requests. HR handles manager attendance and escalated requests.</p></div></div></div><form className="attendance-request-form" onSubmit={submitCorrection}><label>Date<input name="date" type="date" max={new Date().toISOString().slice(0, 10)} required defaultValue={new Date().toISOString().slice(0, 10)} /></label><label>Requested status<select name="status"><option value="present">Present</option><option value="half_day">Half day</option><option value="absent">Absent</option></select></label><label className="attendance-reason-field">Reason<input name="reason" minLength={3} maxLength={500} required placeholder="Why does this record need correction?" /></label><Button disabled={busy}>{busy ? 'Submitting...' : 'Submit request'}</Button></form></Card>}

    {user?.role === 'hr_admin' && employees.some(person => person.role === 'manager') && <Card className="manager-routing-card"><div className="attendance-section-title"><div><span className="attendance-section-icon"><ShieldCheck size={17} /></span><div><strong>Manager attendance routing</strong><p>Route a manager's team to HR when that manager is unavailable.</p></div></div></div><div className="manager-routing-list">{employees.filter(person => person.role === 'manager').map(manager => { const team = employees.filter(person => person.role === 'employee' && person.manager_id === manager.id); const hrHandling = !manager.is_active || manager.attendance_unavailable; return <div className="manager-routing-group" key={manager.id}><div className="manager-routing-row"><div><strong>{manager.name}</strong><span>{manager.department || manager.job_title || 'Manager'}</span></div><Badge tone={hrHandling ? 'amber' : 'green'}>{hrHandling ? 'HR handling' : 'Manager handling'}</Badge><Button variant="secondary" disabled={availabilityBusy === manager.id || !manager.is_active} onClick={() => void toggleManagerAvailability(manager)}>{availabilityBusy === manager.id ? 'Saving...' : !manager.is_active ? 'Manager inactive' : manager.attendance_unavailable ? 'Return to manager' : 'Route to HR'}</Button></div>{hrHandling && <div className="manager-team-list"><strong className="manager-team-title">Employees under {manager.name} · {team.length}</strong>{team.length ? team.map(person => <div className="manager-team-person" key={person.id}><div><strong>{person.name}</strong><span>{person.employee_no} · {person.department || person.job_title || 'Employee'}</span></div>{person.is_active ? <Button onClick={() => { setSelectedEmployeeId(String(person.id)); setShowForm(true); }}>Mark attendance</Button> : <Badge tone="neutral">Inactive</Badge>}</div>) : <p>No employees are assigned to this manager.</p>}</div>}</div>; })}</div></Card>}

    <Card className="table-card"><div className="table-toolbar"><div className="table-title"><span className="toolbar-icon"><ClipboardCheck size={17} /></span><div><strong>Attendance register</strong><span>{validRows.length} records this month</span></div></div><span className="table-hint">{user?.role === 'hr_admin' ? 'HR can mark or override any employee and manager' : user?.role === 'manager' ? 'Managers can mark direct reports while available' : 'Showing your attendance records'}</span></div>{loading ? <Loading /> : validRows.length ? <div className="table-scroll"><table><thead><tr><th>Person</th><th>Date</th><th>Status</th>{canManage && <th>Update</th>}</tr></thead><tbody>{validRows.map(row => { const employee = employees.find(item => item.id === row.employee_id); const allowed = canMarkPerson(employee); return <tr key={row.id}><td><div className="person-cell"><span className="person-avatar avatar-2">{row.employee_name.split(' ').map(part => part[0]).slice(0, 2).join('')}</span><div>{user?.role === 'hr_admin' && employee ? <button type="button" className="attendance-person-link" onClick={() => setSelectedProfile(employee)}>{row.employee_name}</button> : <strong>{row.employee_name}</strong>}<span>{row.employee_no} · {employee?.role === 'manager' ? 'Manager' : 'Employee'}</span></div></div></td><td>{new Date(`${row.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</td><td><Badge tone={statusTone(row.status)}>{row.status.replace('_', ' ')}</Badge></td>{canManage && <td>{allowed ? <select className="small-select" aria-label={`Set attendance for ${row.employee_name}`} value={row.status} onChange={e => void setStatus(employee!, row.date, e.target.value)}><option value="present">Present</option><option value="half_day">Half day</option><option value="absent">Absent</option></select> : <span className="attendance-readonly">{employee?.role === 'manager' ? 'HR only' : 'HR handling'}</span>}</td>}</tr>; })}</tbody></table></div> : <EmptyState title="No attendance records" detail="Records will appear as attendance is marked for this month." />}</Card>

    <Card className="table-card attendance-requests-card"><div className="table-toolbar"><div className="table-title"><span className="toolbar-icon"><AlertTriangle size={17} /></span><div><strong>{user?.role === 'hr_admin' ? 'Attendance correction queue' : user?.role === 'manager' ? 'Team requests and your requests' : 'Your correction requests'}</strong><span>{requests.filter(item => item.status === 'pending').length} pending</span></div></div></div>{loading ? <Loading /> : requests.length ? <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Date</th><th>Request</th><th>Reason</th><th>Assigned to</th><th>Status</th><th>Action</th></tr></thead><tbody>{requests.map(request => { const canReview = user?.role === 'hr_admin' || (user?.role === 'manager' && request.assigned_to_id === user.id); return <tr key={request.id}><td>{request.employee_name}<span className="table-sub">{request.employee_no}</span></td><td>{new Date(`${request.date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td><Badge tone={statusTone(request.requested_status)}>{request.requested_status.replace('_', ' ')}</Badge></td><td className="attendance-reason-cell">{request.reason}{request.escalation_reason && <span className="table-sub">{request.escalation_reason}</span>}</td><td>{request.assigned_to_name}<span className="table-sub">{request.assigned_to_role === 'hr_admin' ? 'HR' : 'Manager'}</span></td><td><Badge tone={statusTone(request.status)}>{request.status}</Badge></td><td>{request.status === 'pending' && canReview ? <div className="attendance-review-actions"><Button onClick={() => void review(request, 'approve')}>Approve</Button><Button variant="secondary" onClick={() => void review(request, 'reject')}>Reject</Button></div> : request.reviewed_by_name ? <span className="table-sub">Reviewed by {request.reviewed_by_name}</span> : '—'}</td></tr>; })}</tbody></table></div> : <EmptyState title="No correction requests" detail="Attendance requests will appear here for the responsible manager or HR." />}</Card>

    {showForm && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) { setShowForm(false); setSelectedEmployeeId(''); } }}><section className="modal modal-narrow"><div className="modal-heading"><div><p className="eyebrow">TIME & PRESENCE</p><h2>Mark attendance</h2></div><button className="close-button" onClick={() => { setShowForm(false); setSelectedEmployeeId(''); }}>×</button></div><form className="modal-form" onSubmit={submitMark}><label>{user?.role === 'hr_admin' ? 'Employee or manager' : 'Employee'}<select name="employee_id" required defaultValue={selectedEmployeeId}>{markableEmployees.map(person => <option key={person.id} value={person.id}>{user?.role === 'hr_admin' ? `${person.name} · ${person.role === 'manager' ? 'Manager' : person.employee_no}` : person.name}</option>)}</select></label><label>Date<input name="date" type="date" max={new Date().toISOString().slice(0, 10)} required defaultValue={new Date().toISOString().slice(0, 10)} /></label><label>Status<select name="status"><option value="present">Present</option><option value="half_day">Half day</option><option value="absent">Absent</option></select><small className="field-help">An absent workday without approved leave deducts one available casual leave day. Weekends, holidays, half days, and absences with no balance do not deduct casual leave.</small></label><label>Reason (optional)<input name="reason" maxLength={500} placeholder="For audit history" /></label><div className="modal-actions"><Button type="button" variant="secondary" onClick={() => { setShowForm(false); setSelectedEmployeeId(''); }}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving...' : 'Save attendance'}</Button></div></form></section></div>}
    {selectedProfile && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedProfile(null); }}><section className="modal modal-narrow" role="dialog" aria-modal="true" aria-labelledby="attendance-profile-title"><div className="modal-heading"><div><p className="eyebrow">{selectedProfile.role === 'manager' ? 'MANAGER PROFILE' : 'EMPLOYEE PROFILE'}</p><h2 id="attendance-profile-title">{selectedProfile.name}</h2></div><button className="close-button" aria-label="Close profile" onClick={() => setSelectedProfile(null)}>×</button></div><div className="attendance-profile-details"><div><span>Employee ID</span><strong>{selectedProfile.employee_no}</strong></div><div><span>Department</span><strong>{selectedProfile.department || 'Not provided'}</strong></div><div><span>Job title</span><strong>{selectedProfile.job_title || 'Not provided'}</strong></div><div><span>Role</span><strong>{selectedProfile.role === 'manager' ? 'Manager' : 'Employee'}</strong></div><div><span>Email</span>{selectedProfile.email ? <a href={`mailto:${selectedProfile.email}`}>{selectedProfile.email}</a> : <strong>Not provided</strong>}</div><div><span>Phone</span>{selectedProfile.phone ? <a href={`tel:${selectedProfile.phone}`}>{selectedProfile.phone}</a> : <strong>Not provided</strong>}</div><div><span>Manager</span><strong>{selectedProfile.manager_name || 'Not assigned'}</strong></div></div></section></div>}
  </>;
}
