import { useEffect, useState, type FormEvent } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { api } from '../services/api';
import type { Employee, LeaveBalance, LeaveBalanceAdjustment } from '../types';
import { Badge, Button, Card, EmptyState, ErrorMessage, Loading } from './ui';

export function LeaveEntitlementManager() {
  const [people, setPeople] = useState<Employee[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [adjustments, setAdjustments] = useState<LeaveBalanceAdjustment[]>([]);
  const [selected, setSelected] = useState<{ employee: Employee; leaveType: 'casual' | 'sick' } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const year = new Date().getFullYear();

  async function load() {
    setLoading(true);
    try {
      const [employeesResult, balanceRows, adjustmentRows] = await Promise.all([
        api.employees('', true, 1, 200),
        api.leaveBalances(),
        api.leaveBalanceAdjustments(undefined, year),
      ]);
      setPeople(employeesResult.items.filter(person => person.role !== 'hr_admin'));
      setBalances(balanceRows);
      setAdjustments(adjustmentRows);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load leave entitlements.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await api.adjustLeaveBalance({
        employee_id: selected.employee.id,
        leave_type: selected.leaveType,
        year: Number(form.get('year')),
        days: Number(form.get('days')),
        reason: String(form.get('reason')),
      });
      setSelected(null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not adjust leave entitlement.'); }
    finally { setBusy(false); }
  }

  return <>
    <Card className="table-card leave-entitlement-card">
      <div className="table-toolbar"><div className="table-title"><span className="toolbar-icon"><SlidersHorizontal size={17} /></span><div><strong>Leave entitlements</strong><span>HR-controlled adjustments · {year}</span></div></div></div>
      {error && <ErrorMessage message={error} />}
      {loading ? <Loading /> : people.length ? <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Casual entitlement</th><th>Sick entitlement</th><th>Adjust</th></tr></thead><tbody>{people.map(person => {
        const balance = balances.find(item => item.employee_id === person.id);
        return <tr key={person.id}><td><strong>{person.name}</strong><span className="table-sub">{person.employee_no} · {person.department}</span></td><td>{balance?.casual.entitlement ?? '—'} days<span className="table-sub">{balance ? `${balance.casual.used} used · ${balance.casual.reserved} pending` : ''}</span></td><td>{balance?.sick.entitlement ?? '—'} days<span className="table-sub">{balance ? `${balance.sick.used} used · ${balance.sick.reserved} pending` : ''}</span></td><td><div className="row-actions"><Button variant="secondary" onClick={() => setSelected({ employee: person, leaveType: 'casual' })}>Casual</Button><Button variant="secondary" onClick={() => setSelected({ employee: person, leaveType: 'sick' })}>Sick</Button></div></td></tr>;
      })}</tbody></table></div> : <EmptyState title="No active employees" detail="Entitlement adjustments will appear here when employees are added." />}
      {adjustments.length > 0 && <div className="leave-adjustment-history"><h3>Recent adjustments</h3><div className="table-scroll"><table><thead><tr><th>Employee</th><th>Leave type</th><th>Change</th><th>Reason</th><th>Adjusted by</th></tr></thead><tbody>{adjustments.slice(0, 20).map(item => <tr key={item.id}><td>{item.employee_name}</td><td>{item.leave_type === 'casual' ? 'Casual' : 'Sick'}</td><td><Badge tone={item.days > 0 ? 'green' : 'red'}>{item.days > 0 ? '+' : ''}{item.days} days</Badge></td><td>{item.reason}</td><td>{item.adjusted_by_name}</td></tr>)}</tbody></table></div></div>}
    </Card>

    {selected && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setSelected(null); }}><section className="modal modal-narrow" role="dialog" aria-modal="true" aria-labelledby="leave-adjustment-title"><div className="modal-heading"><div><p className="eyebrow">CONTROLLED ADJUSTMENT</p><h2 id="leave-adjustment-title">Adjust {selected.employee.name}'s {selected.leaveType} leave</h2></div><button className="close-button" disabled={busy} onClick={() => setSelected(null)}>×</button></div><p className="modal-intro">Use a positive number to add days or a negative number to remove days. Adjustments are recorded and the employee is notified.</p><form className="modal-form" onSubmit={save}><label>Calendar year<input type="number" name="year" min="2000" max="2100" required defaultValue={year} /></label><label>Adjustment in days<input type="number" name="days" min="-30" max="30" step="1" required /></label><label>Reason<textarea name="reason" minLength={3} maxLength={500} required rows={3} /></label>{error && <ErrorMessage message={error} />}<div className="modal-actions"><Button type="button" variant="secondary" disabled={busy} onClick={() => setSelected(null)}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving...' : 'Save adjustment'}</Button></div></form></section></div>}
  </>;
}
