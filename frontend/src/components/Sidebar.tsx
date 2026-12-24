import { NavLink } from 'react-router-dom';
import { Activity, Bot, CalendarDays, ClipboardCheck, LayoutDashboard, Users, BriefcaseBusiness, X } from 'lucide-react';
import type { Role } from '../types';

const links = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, roles: ['hr_admin', 'manager', 'employee'] },
  { to: '/employees', label: 'Employees', icon: Users, roles: ['hr_admin', 'manager', 'employee'] },
  { to: '/attendance', label: 'Attendance', icon: Activity, roles: ['hr_admin', 'manager', 'employee'] },
  { to: '/leave', label: 'Leave management', icon: ClipboardCheck, roles: ['hr_admin', 'manager', 'employee'] },
  { to: '/holidays', label: 'Holidays', icon: CalendarDays, roles: ['hr_admin', 'manager', 'employee'] },
  { to: '/policy', label: 'Policy assistant', icon: Bot, roles: ['hr_admin', 'manager', 'employee'] },
  { to: '/resumes', label: 'Resume screening', icon: BriefcaseBusiness, roles: ['hr_admin'] },
];

export function Sidebar({ role, open, onClose }: { role: Role; open: boolean; onClose: () => void }) {
  return <><button aria-label="Close menu" className={`sidebar-scrim ${open ? 'is-visible' : ''}`} onClick={onClose} /><aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
    <div className="brand"><div className="brand-mark">N</div><div><strong>northwind</strong><span>PEOPLE PLATFORM</span></div><button className="mobile-close" onClick={onClose} aria-label="Close menu"><X size={18} /></button></div>
    <p className="nav-label">WORKSPACE</p><nav>{links.filter(link => link.roles.includes(role)).map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={onClose} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Leave management' && <span className="nav-dot" />}</NavLink>)}</nav>
    <div className="sidebar-bottom"><div className="help-card"><span className="help-icon">?</span><div><strong>Need a hand?</strong><span>Contact your HR partner</span></div></div><span className="sidebar-version">HRMS PORTAL · 1.0</span></div>
  </aside></>;
}
