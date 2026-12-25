import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../services/api';
import type { Employee } from '../types';
import { Button, ErrorMessage } from './ui';

export interface CredentialResult {
  name: string;
  email: string;
  temporary_password: string;
  credential_email: string;
  credential_email_sent: boolean;
  credential_email_error: string | null;
}

export function EmployeeProfileEditor({
  person,
  isHr,
  managers,
  onClose,
  onSaved,
  onCredentials,
}: {
  person: Employee;
  isHr: boolean;
  managers: Employee[];
  onClose: () => void;
  onSaved: (updated: Employee) => void;
  onCredentials: (result: CredentialResult) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoPreview, setPhotoPreview] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    if (person.has_profile_photo) {
      api.employeePhoto(person.id).then(blob => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setPhotoPreview(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      }).catch(() => setPhotoPreview(''));
    }
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [person.id, person.has_profile_photo]);

  useEffect(() => {
    if (!photo) return;
    const objectUrl = URL.createObjectURL(photo);
    setPhotoPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);

  function selectPhoto(file: File | null) {
    setPhoto(file);
    setRemovePhoto(false);
    if (file) setPhotoPreview('');
    else if (!person.has_profile_photo) setPhotoPreview('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const data: Record<string, unknown> = {
        personal_email: form.get('personal_email'),
        phone: form.get('phone'),
        residential_address: form.get('residential_address'),
        emergency_contact_name: form.get('emergency_contact_name'),
        emergency_contact_phone: form.get('emergency_contact_phone'),
        emergency_contact_relationship: form.get('emergency_contact_relationship'),
      };
      if (isHr) {
        const role = String(form.get('role'));
        data.name = form.get('name');
        data.email = form.get('email');
        data.role = role;
        data.manager_id = role === 'employee' && form.get('manager_id') ? Number(form.get('manager_id')) : null;
        data.department = form.get('department');
        data.job_title = form.get('job_title');
        data.date_of_birth = form.get('date_of_birth') || null;
        data.join_date = form.get('join_date');
      }
      let updated = await api.updateEmployee(person.id, data);
      if (photo) {
        await api.uploadEmployeePhoto(person.id, photo);
        updated = { ...updated, has_profile_photo: true };
      } else if (removePhoto) {
        await api.removeEmployeePhoto(person.id);
        updated = { ...updated, has_profile_photo: false };
      }
      if (!isHr) {
        const name = String(form.get('requested_name') ?? '').trim();
        const birthDate = String(form.get('requested_date_of_birth') ?? '').trim();
        const reason = String(form.get('request_reason') ?? '').trim();
        if (name && name !== person.name) await api.submitProfileChangeRequest({ field_name: 'name', requested_value: name, reason });
        if (birthDate && birthDate !== (person.date_of_birth ?? '')) await api.submitProfileChangeRequest({ field_name: 'date_of_birth', requested_value: birthDate, reason });
        if ((name && name !== person.name) || (birthDate && birthDate !== (person.date_of_birth ?? ''))) window.dispatchEvent(new Event('hrms:profile-requests-updated'));
      }
      onSaved(updated);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save profile changes.');
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!window.confirm(`Reset the password for ${person.name}?`)) return;
    setBusy(true);
    setError('');
    try {
      onCredentials(await api.resetEmployeePassword(person.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reset this password.');
    } finally {
      setBusy(false);
    }
  }

  const initials = person.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="modal profile-editor-modal" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-heading"><div><p className="eyebrow">{isHr ? 'HR PROFILE MANAGEMENT' : 'MY PROFILE'}</p><h2 id="profile-editor-title">{isHr ? `Edit ${person.name}` : 'Edit my profile'}</h2></div><button className="close-button" aria-label="Close profile editor" disabled={busy} onClick={onClose}>×</button></div>
      <form className="modal-form" onSubmit={save}>
        <div className="profile-photo-editor"><span className="profile-photo-preview">{photoPreview ? <img src={photoPreview} alt="Profile preview" /> : initials}</span><div><strong>Profile photo</strong><span>PNG, JPEG, or WebP · up to 2 MB</span><label className="small-text-button profile-photo-picker">Choose photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => selectPhoto(event.target.files?.[0] ?? null)} /></label>{person.has_profile_photo && !removePhoto && <button type="button" className="small-text-button profile-photo-remove" onClick={() => { setPhoto(null); setRemovePhoto(true); setPhotoPreview(''); }}>Remove photo</button>}</div></div>
        <div className="form-grid">
          <label>Employee ID<input value={person.employee_no} readOnly /></label>
          {isHr ? <label>Full name<input name="name" required maxLength={120} defaultValue={person.name} /></label> : <label>Full name<input value={person.name} readOnly /></label>}
          {isHr ? <label>Official email<input name="email" type="email" required defaultValue={person.email} /></label> : <label>Official email<input value={person.email} readOnly /></label>}
          <label>Personal email<input name="personal_email" type="email" maxLength={255} defaultValue={person.personal_email ?? ''} /></label>
          <label>Phone number<input name="phone" maxLength={40} defaultValue={person.phone} /></label>
          <label className="form-span-all">Residential address<textarea name="residential_address" rows={2} maxLength={500} defaultValue={person.residential_address ?? ''} /></label>
          <label>Emergency contact name<input name="emergency_contact_name" maxLength={120} defaultValue={person.emergency_contact_name ?? ''} /></label>
          <label>Emergency contact phone<input name="emergency_contact_phone" maxLength={40} defaultValue={person.emergency_contact_phone ?? ''} /></label>
          <label>Relationship<input name="emergency_contact_relationship" maxLength={80} defaultValue={person.emergency_contact_relationship ?? ''} /></label>
          {isHr ? <>
            <label>Date of birth<input name="date_of_birth" type="date" max={new Date().toISOString().slice(0, 10)} defaultValue={person.date_of_birth ?? ''} /></label>
            <label>Department<input name="department" required maxLength={120} defaultValue={person.department} /></label>
            <label>Designation<input name="job_title" required maxLength={120} defaultValue={person.job_title} /></label>
            <label>Role<select name="role" defaultValue={person.role}><option value="employee">Employee</option><option value="manager">Manager</option><option value="hr_admin">HR admin</option></select></label>
            <label>Reporting manager<select name="manager_id" defaultValue={person.manager_id ?? ''}><option value="">No manager</option>{managers.filter(manager => manager.id !== person.id).map(manager => <option key={manager.id} value={manager.id}>{manager.name}</option>)}</select></label>
            <label>Joining date<input name="join_date" type="date" required defaultValue={person.join_date} /></label>
            <label>Employment status<input value={person.is_active ? 'Active' : 'Inactive'} readOnly /></label>
          </> : <>
            <label>Date of birth<input value={person.date_of_birth ?? 'Not provided'} readOnly /></label>
            <label>Department<input value={person.department} readOnly /></label>
            <label>Designation<input value={person.job_title} readOnly /></label>
            <label>Reporting manager<input value={person.manager_name ?? 'Not assigned'} readOnly /></label>
            <label>Joining date<input value={person.join_date} readOnly /></label>
            <label>Employment status<input value={person.is_active ? 'Active' : 'Inactive'} readOnly /></label>
          </>}
        </div>
        {!isHr && <section className="profile-change-request-fields"><div><strong>Request a name or birth-date change</strong><p>HR reviews these changes before they appear on your profile.</p></div><label>Requested full name<input name="requested_name" maxLength={120} placeholder={person.name} /></label><label>Requested date of birth<input name="requested_date_of_birth" type="date" max={new Date().toISOString().slice(0, 10)} /></label><label>Reason for request<textarea name="request_reason" rows={2} maxLength={500} placeholder="Optional note for HR" /></label></section>}
        {error && <ErrorMessage message={error} />}
        <div className="modal-actions">{isHr && <Button type="button" variant="secondary" disabled={busy} onClick={() => void resetPassword()}>Reset password</Button>}<Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving...' : 'Save profile'}</Button></div>
      </form>
    </section>
  </div>;
}
