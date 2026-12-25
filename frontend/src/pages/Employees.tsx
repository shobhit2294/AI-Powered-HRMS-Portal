import { Check, Copy, Plus, Search, UserRound, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import type { Employee, JobDescription } from '../types';
import { Badge, Button, Card, EmptyState, ErrorMessage, Loading, PageHeading } from '../components/ui';
import { EmployeeProfileEditor, type CredentialResult } from '../components/EmployeeProfileEditor';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { ProfileChangeRequests } from '../components/ProfileChangeRequests';

const initials = (name: string) => name.split(/\s+/).map(word => word[0]).slice(0, 2).join('').toUpperCase();

export default function Employees() {
  const { user, setUser } = useAuth();
  const [rows, setRows] = useState<Employee[]>([]);
  const [managerOptions, setManagerOptions] = useState<Employee[]>([]);
  const [q, setQ] = useState('');
  const [activeFilter, setActiveFilter] = useState('active');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<CredentialResult | null>(null);
  const [copiedValue, setCopiedValue] = useState('');
  const [openRoles, setOpenRoles] = useState<JobDescription[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [rolesError, setRolesError] = useState('');
  const canManage = user?.role === 'hr_admin';
  const search = useDebouncedValue(q);

  async function reload() {
    setLoading(true);
    setError('');
    try {
      const [result, allManagers] = await Promise.all([
        api.employees(search, activeFilter === 'all' ? null : activeFilter === 'active'),
        canManage ? api.employees('', true) : Promise.resolve(null),
      ]);
      setRows(result.items);
      if (allManagers) setManagerOptions(allManagers.items.filter(item => item.role === 'manager'));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load employee records.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { void reload(); }, [search, activeFilter, canManage]);
  useEffect(() => {
    const refresh = () => void reload();
    window.addEventListener('hrms:profile-requests-updated', refresh);
    return () => window.removeEventListener('hrms:profile-requests-updated', refresh);
  }, [search, activeFilter, canManage]);
  useEffect(() => {
    if (!canManage) return;
    api.jobDescriptions().then(setOpenRoles).catch(e => setRolesError(e instanceof Error ? e.message : 'Could not load open roles.')).finally(() => setRolesLoading(false));
  }, [canManage]);

  async function createEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const data = {
      employee_no: form.get('employee_no'),
      name: form.get('name'),
      notification_email: form.get('personal_email'),
      role: form.get('role'),
      manager_id: form.get('manager_id') ? Number(form.get('manager_id')) : null,
      department: form.get('department'),
      job_title: form.get('job_title'),
      phone: form.get('phone'),
      residential_address: form.get('residential_address'),
      emergency_contact_name: form.get('emergency_contact_name'),
      emergency_contact_phone: form.get('emergency_contact_phone'),
      emergency_contact_relationship: form.get('emergency_contact_relationship'),
      date_of_birth: form.get('date_of_birth') || null,
      join_date: form.get('join_date'),
    };
    try {
      setCredentials(await api.createEmployee(data));
      setCreateOpen(false);
      await reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create this account.'); }
    finally { setBusy(false); }
  }

  async function copyCredential(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      window.setTimeout(() => setCopiedValue(current => current === value ? '' : current), 1800);
    } catch { setError('Could not copy the credential. Select and copy it manually.'); }
  }

  async function toggle(row: Employee) {
    try { if (row.is_active) await api.deactivateEmployee(row.id); else await api.activateEmployee(row.id); await reload(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not update employment status.'); }
  }

  function onProfileSaved(updated: Employee) {
    if (updated.id === user?.id) setUser(updated);
    setEditing(null);
    void reload();
  }

  return <>
    <PageHeading eyebrow="PEOPLE DIRECTORY" title="Employees" subtitle="A clear view of the people and teams you work with." action={<div className="employee-page-actions">{canManage && user && <Button variant="secondary" onClick={() => setEditing(user)}><UserRound size={16} /> Edit my profile</Button>}{canManage && <Button onClick={() => { setError(''); setCreateOpen(true); }}><Plus size={17} /> Add employee</Button>}{!canManage && user && <Button variant="secondary" onClick={() => setEditing(user)}><UserRound size={16} /> Edit my profile</Button>}</div>} />
    {error && <ErrorMessage message={error} />}
    <Card className="table-card">
      <div className="table-toolbar"><div className="table-title"><span className="toolbar-icon"><Users size={17} /></span><div><strong>Directory</strong><span>{rows.length} people shown</span></div></div><div className="directory-controls">{canManage && <select className="filter-select" value={activeFilter} onChange={event => setActiveFilter(event.target.value)} aria-label="Filter account status"><option value="active">Active people</option><option value="inactive">Inactive people</option><option value="all">All accounts</option></select>}<label className="search-box"><Search size={16} /><input value={q} onChange={event => setQ(event.target.value)} placeholder="Search people" aria-label="Search people" /></label></div></div>
      {loading ? <Loading /> : rows.length ? <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Department</th><th>Role</th>{user?.role !== 'manager' && <th>Manager</th>}<th>Joined</th>{canManage && <th>Account</th>}</tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><div className="person-cell"><ProfileAvatar employeeId={row.id} hasPhoto={!!canManage || row.id === user?.id ? row.has_profile_photo : false} fallback={initials(row.name)} className={`person-avatar avatar-${row.id % 5}`} /><div><strong>{row.name}</strong><span>{row.employee_no} · {row.email}</span></div></div></td><td>{row.department || '—'}<span className="table-sub">{row.job_title}</span></td><td><span className="role-chip">{row.role === 'hr_admin' ? 'HR admin' : row.role}</span></td>{user?.role !== 'manager' && <td>{row.manager_name || '—'}</td>}<td>{new Date(`${row.join_date}T12:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</td>{canManage && <td><div className="employee-actions"><button className="small-text-button" onClick={() => setEditing(row)}>Edit</button><button className="inline-state" onClick={() => void toggle(row)}><Badge tone={row.is_active ? 'green' : 'neutral'}>{row.is_active ? 'Deactivate' : 'Activate'}</Badge></button></div></td>}</tr>)}</tbody></table></div> : <EmptyState title="No people found" detail="Try another search or add an employee to the directory." />}
    </Card>
    {!canManage && user && <div className="directory-note"><UserRound size={16} /> Your access shows {user.role === 'manager' ? 'your direct reports and your own profile' : 'your profile'}.</div>}
    {user && <ProfileChangeRequests isHr={!!canManage} />}

    {editing && <EmployeeProfileEditor person={editing} isHr={!!canManage} managers={managerOptions} onClose={() => setEditing(null)} onSaved={onProfileSaved} onCredentials={setCredentials} />}

    {createOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setCreateOpen(false); }}><section className="modal profile-editor-modal" role="dialog" aria-modal="true" aria-labelledby="add-employee-title">
      <div className="modal-heading"><div><p className="eyebrow">NEW PROFILE</p><h2 id="add-employee-title">Add employee or manager</h2></div><button className="close-button" disabled={busy} onClick={() => setCreateOpen(false)}>×</button></div>
      <form className="modal-form" onSubmit={createEmployee}><div className="form-grid">
        <label>Full name<input name="name" required maxLength={120} /></label><label>Employee ID<input name="employee_no" required maxLength={40} /></label>
        <label>Personal email<input name="personal_email" type="email" required maxLength={255} placeholder="person@example.com" /><small className="field-help">Generated login details are sent to this address.</small></label>
        <label>Department<input name="department" required maxLength={120} /></label>
        <label>Role<select name="role" defaultValue="employee"><option value="employee">Employee</option><option value="manager">Manager</option></select></label>
        <label>Reporting manager<select name="manager_id" defaultValue=""><option value="">No manager</option>{managerOptions.map(manager => <option key={manager.id} value={manager.id}>{manager.name}</option>)}</select></label>
        <label>Designation<select name="job_title" required defaultValue="" disabled={rolesLoading || openRoles.length === 0}><option value="">{rolesLoading ? 'Loading open roles...' : 'Select an open role'}</option>{openRoles.map(role => <option key={role.id} value={role.title}>{role.title}</option>)}</select>{rolesError && <small className="field-help">{rolesError}</small>}{!rolesLoading && openRoles.length === 0 && !rolesError && <small className="field-help">Add open roles to data/job_description first.</small>}</label>
        <label>Official phone<input name="phone" maxLength={40} /></label><label>Date of birth<input name="date_of_birth" type="date" max={new Date().toISOString().slice(0, 10)} /></label>
        <label>Joining date<input name="join_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></label>
        <label className="form-span-all">Residential address<textarea name="residential_address" rows={2} maxLength={500} /></label>
        <label>Emergency contact name<input name="emergency_contact_name" maxLength={120} /></label><label>Emergency contact phone<input name="emergency_contact_phone" maxLength={40} /></label><label>Emergency contact relationship<input name="emergency_contact_relationship" maxLength={80} /></label>
      </div>{error && <ErrorMessage message={error} />}<div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button><Button disabled={busy || rolesLoading || openRoles.length === 0}>{busy ? 'Creating...' : 'Create profile'}</Button></div></form>
    </section></div>}

    {credentials && <div className="modal-backdrop"><section className="modal modal-narrow credential-modal" role="dialog" aria-modal="true" aria-labelledby="credentials-title"><div className="modal-heading"><div><p className="eyebrow">ACCOUNT CREDENTIALS</p><h2 id="credentials-title">{credentials.name}</h2></div><button className="close-button" aria-label="Close credentials" onClick={() => { setCredentials(null); setCopiedValue(''); }}>×</button></div><p className="credential-intro">{credentials.credential_email_sent ? `Login credentials were sent to ${credentials.credential_email}.` : `Email could not be sent to ${credentials.credential_email || 'the personal email on file'}. ${credentials.credential_email_error ?? 'Copy these details and share them manually.'}`}</p><div className="credential-value"><span>Official email</span><code>{credentials.email}</code><Button variant="secondary" onClick={() => void copyCredential(credentials.email)}>{copiedValue === credentials.email ? <Check size={15} /> : <Copy size={15} />}{copiedValue === credentials.email ? 'Copied' : 'Copy'}</Button></div><div className="credential-value"><span>Temporary password</span><code>{credentials.temporary_password}</code><Button variant="secondary" onClick={() => void copyCredential(credentials.temporary_password)}>{copiedValue === credentials.temporary_password ? <Check size={15} /> : <Copy size={15} />}{copiedValue === credentials.temporary_password ? 'Copied' : 'Copy'}</Button></div><p className="credential-security-note">The password is stored as a secure hash in the account database. Share the temporary password with the account holder.</p><div className="modal-actions"><Button onClick={() => { setCredentials(null); setCopiedValue(''); }}>Done</Button></div></section></div>}
  </>;
}
