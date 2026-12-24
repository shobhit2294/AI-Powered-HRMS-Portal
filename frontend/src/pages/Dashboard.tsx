import { ArrowRight, CalendarCheck, CircleAlert, Clock3, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, EmptyState, ErrorMessage, Loading, PageHeading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { DashboardData } from '../types';

const dateLabel = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api.dashboard().then(setData).catch(e => setError(e.message)); }, []);
  if (error) return <ErrorMessage message={error} />;
  if (!data) return <Loading label="Preparing your overview..." />;
  const present = data.today_attendance.present ?? 0;
  const absent = data.today_attendance.absent ?? 0;
  const half = data.today_attendance.half_day ?? 0;
  const welcome = user?.name.split(' ')[0] ?? 'there';
  return <><PageHeading eyebrow={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} title={`Good ${new Date().getHours() < 12 ? 'morning' : 'afternoon'}, ${welcome}.`} subtitle="Here’s what’s happening across your people today." action={<Link className="button button-secondary" to="/leave">View leave requests <ArrowRight size={16} /></Link>} />
    <div className="metric-grid"><Card className="metric-card"><div className="metric-top"><span className="metric-icon metric-purple"><UsersRound size={19} /></span><span className="metric-trend">ACTIVE</span></div><div className="metric-value">{data.headcount}</div><div className="metric-label">{user?.role === 'employee' ? 'Your profile' : 'People in scope'}</div></Card><Card className="metric-card"><div className="metric-top"><span className="metric-icon metric-green"><CalendarCheck size={19} /></span><span className="metric-trend">TODAY</span></div><div className="metric-value">{present + half}</div><div className="metric-label">Marked present <span className="subtle">· {half} half day</span></div></Card><Card className="metric-card"><div className="metric-top"><span className="metric-icon metric-amber"><Clock3 size={19} /></span><span className="metric-trend">NEEDS REVIEW</span></div><div className="metric-value">{data.pending_approvals}</div><div className="metric-label">Pending leave requests</div></Card><Card className="metric-card"><div className="metric-top"><span className="metric-icon metric-red"><CircleAlert size={19} /></span><span className="metric-trend">TODAY</span></div><div className="metric-value">{absent}</div><div className="metric-label">Marked absent</div></Card></div>
    <div className="dashboard-columns"><Card className="section-card"><div className="section-head"><div><h2>Recent leave activity</h2><p>Latest updates from your workspace</p></div><Link className="text-link" to="/leave">All requests <ArrowRight size={14} /></Link></div>{data.recent_leave.length ? <div className="activity-list">{data.recent_leave.map(row => <div className="activity-row" key={row.id}><div className="activity-avatar">{row.employee_name.split(' ').map(part => part[0]).slice(0, 2).join('')}</div><div className="activity-main"><strong>{row.employee_name}</strong><span>{row.leave_type === 'casual' ? 'Casual leave' : 'Sick leave'} · {dateLabel(row.start_date)} – {dateLabel(row.end_date)}</span></div><Badge tone={row.status === 'approved' ? 'green' : row.status === 'pending' ? 'amber' : row.status === 'rejected' ? 'red' : 'neutral'}>{row.status}</Badge></div>)}</div> : <EmptyState title="No leave activity yet" detail="Submitted leave requests will appear here." />}</Card>
      <Card className="section-card attendance-overview"><div className="section-head"><div><h2>Today’s attendance</h2><p>{dateLabel(data.date)}</p></div><Link className="text-link" to="/attendance">Open attendance <ArrowRight size={14} /></Link></div><div className="attendance-ring-wrap"><div className="attendance-ring" style={{ '--present': `${Math.min(100, data.headcount ? (present / data.headcount) * 100 : 0)}%` } as React.CSSProperties}><div><strong>{data.headcount ? Math.round((present / data.headcount) * 100) : 0}%</strong><span>marked</span></div></div></div><div className="attendance-legend"><span><i className="legend-dot dot-green" />Present <strong>{present}</strong></span><span><i className="legend-dot dot-amber" />Half day <strong>{half}</strong></span><span><i className="legend-dot dot-red" />Absent <strong>{absent}</strong></span></div></Card></div>
  </>;
}
