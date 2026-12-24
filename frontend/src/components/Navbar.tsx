import { Bell, ChevronDown, LogOut, Menu, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export function Navbar({ onMenu }: { onMenu: () => void }) {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const initials = user?.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() ?? 'HR';
  const roleLabel = user?.role === 'hr_admin' ? 'HR administrator' : user?.role === 'manager' ? 'Manager' : 'Employee';
  return <header className="topbar"><div className="topbar-left"><button className="menu-button" onClick={onMenu} aria-label="Open navigation"><Menu size={21} /></button><div className="crumb">People <span>/</span> <strong>Workspace</strong></div></div><div className="topbar-actions"><button className="icon-button notification-button" title="Notifications" aria-label="Notifications"><Bell size={18} /><i /></button><div className="profile-wrap"><button className="profile-button" onClick={() => setOpen(!open)}><span className="avatar">{initials}</span><span className="profile-copy"><strong>{user?.name}</strong><small>{roleLabel}</small></span><ChevronDown size={15} /></button>{open && <div className="profile-menu"><div className="profile-menu-head"><span className="avatar">{initials}</span><div><strong>{user?.name}</strong><span>{user?.email}</span></div></div><div className="profile-menu-info"><Settings2 size={15} /> {user?.department || 'People'} · {user?.job_title || roleLabel}</div><button onClick={() => { setOpen(false); void signOut(); }}><LogOut size={15} /> Sign out</button></div>}</div></div></header>;
}
