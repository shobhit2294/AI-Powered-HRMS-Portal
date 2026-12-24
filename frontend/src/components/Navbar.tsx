import { Bell, ChevronDown, KeyRound, LogOut, Menu, Settings2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import ChangePasswordDialog from './ChangePasswordDialog';

export function Navbar({ onMenu }: { onMenu: () => void }) {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const profileWrapRef = useRef<HTMLDivElement>(null);
  const initials = user?.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() ?? 'HR';
  const roleLabel = user?.role === 'hr_admin' ? 'HR administrator' : user?.role === 'manager' ? 'Manager' : 'Employee';

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileWrapRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return <>
    <header className="topbar">
      <div className="topbar-left"><button className="menu-button" onClick={onMenu} aria-label="Open navigation"><Menu size={21} /></button><div className="crumb">People <span>/</span> <strong>Workspace</strong></div></div>
      <div className="topbar-actions">
        <button className="icon-button notification-button" title="Notifications" aria-label="Notifications"><Bell size={18} /><i /></button>
        <div className="profile-wrap" ref={profileWrapRef}>
          <button className="profile-button" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(value => !value)}><span className="avatar">{initials}</span><span className="profile-copy"><strong>{user?.name}</strong><small>{roleLabel}</small></span><ChevronDown size={15} /></button>
          {open && <div className="profile-menu" role="menu">
            <div className="profile-menu-head"><span className="avatar">{initials}</span><div><strong>{user?.name}</strong><span>{user?.email}</span></div></div>
            <div className="profile-menu-info"><Settings2 size={15} /> {user?.department || 'People'} · {user?.job_title || roleLabel}</div>
            {user?.role !== 'hr_admin' && <button role="menuitem" onClick={() => { setOpen(false); setPasswordDialogOpen(true); }}><KeyRound size={15} /> Change password</button>}
            <button role="menuitem" onClick={() => { setOpen(false); void signOut(); }}><LogOut size={15} /> Sign out</button>
          </div>}
        </div>
      </div>
    </header>
    {passwordDialogOpen && <ChangePasswordDialog onClose={() => setPasswordDialogOpen(false)} />}
  </>;
}
