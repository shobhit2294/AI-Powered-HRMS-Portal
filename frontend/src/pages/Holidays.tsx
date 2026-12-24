import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { Holiday } from '../types';
import { Button, Card, EmptyState, ErrorMessage, Loading, PageHeading } from '../components/ui';

interface HolidayPeriod {
  name: string;
  start_date: string;
  end_date: string;
  days: number;
}

function nextDate(value: string) {
  const current = new Date(`${value}T00:00:00Z`);
  current.setUTCDate(current.getUTCDate() + 1);
  return current.toISOString().slice(0, 10);
}

function groupHolidayPeriods(items: Holiday[]): HolidayPeriod[] {
  const periods: HolidayPeriod[] = [];
  for (const item of items) {
    const last = periods[periods.length - 1];
    if (last && last.name === item.name && nextDate(last.end_date) === item.date) {
      last.end_date = item.date;
      last.days += 1;
    } else {
      periods.push({ name: item.name, start_date: item.date, end_date: item.date, days: 1 });
    }
  }
  return periods;
}

function formatDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'long', year: 'numeric',
  });
}

function inclusiveDays(start: string, end: string) {
  if (!start || !end) return 0;
  const startTime = Date.parse(`${start}T00:00:00Z`);
  const endTime = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime) return 0;
  return Math.floor((endTime - startTime) / 86_400_000) + 1;
}

export default function Holidays() {
  const { user } = useAuth();
  const [year, setYear] = useState(() => Math.max(new Date().getFullYear(), 2027));
  const [items, setItems] = useState<Holiday[]>([]);
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const periods = groupHolidayPeriods(items);
  const days = inclusiveDays(startDate, endDate);

  function load() {
    setLoading(true);
    api.holidays(year).then(setItems).catch(e => setError(e.message)).finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, [year]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const start = String(form.get('start_date'));
    try {
      await api.addHolidayRange({
        name: String(form.get('name')),
        start_date: start,
        end_date: String(form.get('end_date')),
      });
      setShow(false);
      setStartDate('');
      setEndDate('');
      if (Number(start.slice(0, 4)) !== year) setYear(Number(start.slice(0, 4)));
      else load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add holiday.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(period: HolidayPeriod) {
    if (!window.confirm(`Remove ${period.name} (${period.days} ${period.days === 1 ? 'day' : 'days'})?`)) return;
    try {
      await api.deleteHolidayRange(period);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove holiday.');
    }
  }

  function openForm() {
    setError('');
    setStartDate('');
    setEndDate('');
    setShow(true);
  }

  return <>
    <PageHeading
      eyebrow="COMPANY CALENDAR"
      title="Holidays"
      subtitle="Company holidays are excluded from eligible leave day calculations."
      action={user?.role === 'hr_admin' ? <Button onClick={openForm}><Plus size={17} /> Add holiday</Button> : undefined}
    />
    {error && <ErrorMessage message={error} />}

    <Card className="table-card">
      <div className="table-toolbar">
        <div className="table-title"><span className="toolbar-icon"><CalendarDays size={17} /></span><div><strong>Holiday calendar</strong><span>{items.length} days in {year}</span></div></div>
        <select aria-label="Calendar year" className="filter-select" value={year} onChange={e => setYear(Number(e.target.value))}>
          {[year - 1, year, year + 1].map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
      {loading ? <Loading /> : periods.length ? <div className="table-scroll">
        <table>
          <thead><tr><th>Date period</th><th>Holiday</th><th>Duration</th>{user?.role === 'hr_admin' && <th>Action</th>}</tr></thead>
          <tbody>{periods.map(period => <tr key={`${period.start_date}-${period.name}`}>
            <td><strong>{formatDate(period.start_date)}</strong>{period.days > 1 && <span className="table-sub">Through {formatDate(period.end_date)}</span>}</td>
            <td>{period.name}</td>
            <td>{period.days} {period.days === 1 ? 'day' : 'days'}</td>
            {user?.role === 'hr_admin' && <td><button className="icon-button delete-holiday" aria-label={`Delete ${period.name}`} onClick={() => void remove(period)}><Trash2 size={16} /></button></td>}
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title="No holidays added yet" detail="Add your company holiday calendar to keep leave day calculations accurate." />}
    </Card>

    {show && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShow(false); }}>
      <section className="modal modal-narrow">
        <div className="modal-heading"><div><p className="eyebrow">COMPANY CALENDAR</p><h2>Add a holiday</h2></div><button className="close-button" onClick={() => setShow(false)}>×</button></div>
        <form className="modal-form" onSubmit={add}>
          <label>Holiday name<input name="name" maxLength={120} required placeholder="e.g. Festival holiday" /></label>
          <label>Start date<input name="start_date" type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} /></label>
          <label>End date<input name="end_date" type="date" required min={startDate || undefined} value={endDate} onChange={e => setEndDate(e.target.value)} /></label>
          {days > 0 && <p className="holiday-duration-preview">This holiday spans <strong>{days} {days === 1 ? 'day' : 'days'}</strong>, including both dates.</p>}
          {error && <ErrorMessage message={error} />}
          <div className="modal-actions"><Button type="button" variant="secondary" onClick={() => setShow(false)}>Cancel</Button><Button disabled={busy || days === 0}>{busy ? 'Saving...' : 'Add holiday'}</Button></div>
        </form>
      </section>
    </div>}
  </>;
}
