import { ArrowUpRight, CalendarDays, Check, Plus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { LeaveBalance, LeaveRequest } from '../types';
import { Badge, Button, Card, EmptyState, ErrorMessage, Loading, PageHeading } from '../components/ui';
import { LeaveEntitlementManager } from '../components/LeaveEntitlementManager';

const fmt = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export default function LeaveManagement() {
  const { user } = useAuth();
  const [rows, setRows] = useState<LeaveRequest[]>([]);
  const [balance, setBalance] = useState<LeaveBalance | null>(null);
  const [requestBalances, setRequestBalances] = useState<Record<number, LeaveBalance>>({});
  const [filter, setFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canApply = !!user;
  const canReview = user?.role === 'hr_admin' || user?.role === 'manager';

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [requests, ownBalance, balances] = await Promise.all([
        api.leaves(filter === 'all' ? undefined : filter),
        api.balance(),
        api.leaveBalances(),
      ]);
      setRows(requests);
      setBalance(ownBalance);
      setRequestBalances(Object.fromEntries(balances.map(item => [item.employee_id, item])));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load leave information.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [filter, user?.id, user?.role]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    try {
      await api.submitLeave({
        leave_type: String(data.get('leave_type')),
        start_date: String(data.get('start_date')),
        end_date: String(data.get('end_date')),
        reason: String(data.get('reason')),
      });
      setFormOpen(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit this request.');
    } finally {
      setBusy(false);
    }
  }

  async function decide(row: LeaveRequest, action: 'approve' | 'reject') {
    const note = action === 'reject' ? window.prompt('Add a short note for the employee (optional):') : '';
    if (action === 'reject' && note === null) return;
    setError('');
    try {
      await api.reviewLeave(row.id, action, note ?? '');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the request.');
    }
  }

  async function cancel(row: LeaveRequest) {
    if (!window.confirm('Cancel this leave request?')) return;
    try {
      await api.cancelLeave(row.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel the request.');
    }
  }

  return <>
    <PageHeading
      eyebrow="TIME AWAY"
      title="Leave management"
      subtitle={user?.role === 'hr_admin' ? 'Manage company leave and your own requests. Another HR administrator must review your leave.' : 'Keep track of balances, requests, and approvals in one place.'}
      action={canApply ? <Button onClick={() => setFormOpen(true)}><Plus size={17} /> Request leave</Button> : undefined}
    />
    {error && <ErrorMessage message={error} />}

    {balance && <div className="balance-grid">{(['casual', 'sick'] as const).map(type => <Card className="balance-card" key={type}>
      <div className="balance-top"><div><span className="balance-icon"><CalendarDays size={17} /></span><span className="balance-name">{type === 'casual' ? 'Casual leave' : 'Sick leave'}</span></div><span className="balance-year">{balance.year} ENTITLEMENT</span></div>
      <div className="balance-total">{balance[type].available}<span> days available</span></div>
      <div className="balance-meter"><i style={{ width: `${balance[type].entitlement ? (balance[type].available / balance[type].entitlement) * 100 : 0}%` }} /></div>
      <div className="balance-breakdown"><span>Entitled <strong>{balance[type].entitlement}</strong></span><span>Used <strong>{balance[type].used}</strong></span><span>Pending <strong>{balance[type].reserved}</strong></span></div>
    </Card>)}</div>}

    {user?.role === 'hr_admin' && <LeaveEntitlementManager />}

    <Card className="table-card">
      <div className="table-toolbar"><div className="table-title"><span className="toolbar-icon"><ArrowUpRight size={17} /></span><div><strong>Requests</strong><span>{rows.length} visible requests</span></div></div>
        <select className="filter-select" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select>
      </div>
      {loading ? <Loading /> : rows.length ? <div className="table-scroll"><table>
        <thead><tr><th>Employee</th><th>Leave type</th><th>Dates</th><th>Days taken</th><th>Days left now</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{rows.map(row => {
          const remaining = requestBalances[row.employee_id]?.[row.leave_type].available;
          return <tr key={row.id}>
            <td><div className="person-cell"><span className="person-avatar avatar-3">{row.employee_name.split(' ').map(part => part[0]).slice(0, 2).join('')}</span><div><strong>{row.employee_name}</strong><span>{row.reason}</span></div></div></td>
            <td>{row.leave_type === 'casual' ? 'Casual' : 'Sick'}</td>
            <td>{fmt(row.start_date)} – {fmt(row.end_date)}</td>
            <td>{row.days}</td>
            <td>{remaining === undefined ? '—' : `${remaining} days`}</td>
            <td><Badge tone={row.status === 'approved' ? 'green' : row.status === 'pending' ? 'amber' : row.status === 'rejected' ? 'red' : 'neutral'}>{row.status}</Badge></td>
            <td><div className="row-actions">{canReview && row.employee_id !== user?.id && row.status === 'pending' && (user?.role === 'hr_admin' || row.employee_role === 'employee') && <><button className="action-icon action-approve" aria-label="Approve leave" title="Approve" onClick={() => void decide(row, 'approve')}><Check size={15} /></button><button className="action-icon action-reject" aria-label="Reject leave" title="Reject" onClick={() => void decide(row, 'reject')}><X size={15} /></button></>}{(row.employee_id === user?.id || user?.role === 'hr_admin') && ['pending', 'approved'].includes(row.status) && <button className="small-text-button" onClick={() => void cancel(row)}>Cancel</button>}{row.review_note && <span className="review-note" title={row.review_note}>Note</span>}</div></td>
          </tr>;
        })}</tbody>
      </table></div> : <EmptyState title="No leave requests" detail="There are no requests for this view. Submit a request to get started." />}
    </Card>

    {formOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setFormOpen(false); }}><section className="modal modal-narrow">
      <div className="modal-heading"><div><p className="eyebrow">TIME AWAY</p><h2>Request leave</h2></div><button className="close-button" onClick={() => setFormOpen(false)}>×</button></div>
      <p className="modal-intro">Leave is counted on eligible weekdays, excluding company holidays.</p>
      <form className="modal-form" onSubmit={submit}>
        <label>Leave type<select name="leave_type"><option value="casual">Casual leave</option><option value="sick">Sick leave</option></select></label>
        <div className="form-grid"><label>Start date<input name="start_date" type="date" min={new Date().toISOString().slice(0, 10)} required /></label><label>End date<input name="end_date" type="date" min={new Date().toISOString().slice(0, 10)} required /></label></div>
        <label>Reason<textarea name="reason" rows={3} minLength={3} maxLength={500} placeholder="Add a short note for your manager" required /></label>
        {error && <ErrorMessage message={error} />}
        <div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button><Button disabled={busy}>{busy ? 'Submitting...' : 'Submit request'}</Button></div>
      </form>
    </section></div>}
  </>;
}
