import { Bell, CheckCheck, ChevronDown, KeyRound, LogOut, Menu, Settings2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { Notification } from '../types';
import ChangePasswordDialog from './ChangePasswordDialog';
import { ProfileAvatar } from './ProfileAvatar';

export function Navbar({ onMenu }: { onMenu: () => void }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const profileWrapRef = useRef<HTMLDivElement>(null);
  const notificationsWrapRef = useRef<HTMLDivElement>(null);
  const initials = user?.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() ?? 'HR';
  const roleLabel = user?.role === 'hr_admin' ? 'HR administrator' : user?.role === 'manager' ? 'Manager' : 'Employee';

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const feed = await api.notifications();
        if (active) { setNotifications(feed.items); setUnreadCount(feed.unread_count); }
      } catch { /* Keep the last known feed visible if a refresh is temporarily unavailable. */ }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [user?.id]);

  useEffect(() => {
    if (!open && !notificationsOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!profileWrapRef.current?.contains(event.target)) setOpen(false);
      if (!notificationsWrapRef.current?.contains(event.target)) setNotificationsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); setNotificationsOpen(false); }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open, notificationsOpen]);

  async function showNotifications() {
    setOpen(false);
    setNotificationsOpen(value => !value);
    try {
      const feed = await api.notifications();
      setNotifications(feed.items);
      setUnreadCount(feed.unread_count);
    } catch { /* The panel still opens with the most recent feed. */ }
  }

  async function openNotification(item: Notification) {
    if (!item.is_read) {
      try { await api.markNotificationRead(item.id); } catch { /* Refresh will reconcile read state. */ }
      setNotifications(current => current.map(row => row.id === item.id ? { ...row, is_read: true } : row));
      setUnreadCount(count => Math.max(0, count - 1));
    }
    setNotificationsOpen(false);
    if (item.target_url) navigate(item.target_url);
  }

  async function markAllRead() {
    if (unreadCount === 0) return;
    try {
      await api.markAllNotificationsRead();
      setNotifications(current => current.map(item => ({ ...item, is_read: true })));
      setUnreadCount(0);
    } catch { /* Leave the feed intact if the API call fails. */ }
  }

  return <>
    <header className="topbar">
      <div className="topbar-left"><button className="menu-button" onClick={onMenu} aria-label="Open navigation"><Menu size={21} /></button><div className="crumb">People <span>/</span> <strong>Workspace</strong></div></div>
      <div className="topbar-actions">
        <div className="notifications-wrap" ref={notificationsWrapRef}>
          <button className={`icon-button notification-button${notificationsOpen ? ' is-open' : ''}`} title="Notifications" aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'} aria-expanded={notificationsOpen} onClick={() => void showNotifications()}><Bell size={18} />{unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}</button>
          {notificationsOpen && <section className="notifications-panel" aria-label="Notifications">
            <div className="notifications-panel-head"><div><strong>Notifications</strong><span>{unreadCount ? `${unreadCount} unread` : 'You are all caught up'}</span></div><button className="notifications-read-all" onClick={() => void markAllRead()} disabled={!unreadCount}><CheckCheck size={15} /> Mark all read</button></div>
            <div className="notifications-list">{notifications.length ? notifications.map(item => <button className={`notification-item${item.is_read ? '' : ' is-unread'}`} key={item.id} onClick={() => void openNotification(item)}><span className={`notification-category notification-${item.category}`}><Bell size={15} /></span><span className="notification-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{new Date(item.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></span>{!item.is_read && <i aria-label="Unread" />}</button>) : <div className="notifications-empty"><Bell size={21} /><strong>No notifications yet</strong><span>Leave and attendance updates will appear here.</span></div>}</div>
          </section>}
        </div>
        <div className="profile-wrap" ref={profileWrapRef}>
          <button className="profile-button" aria-expanded={open} aria-haspopup="menu" onClick={() => { setNotificationsOpen(false); setOpen(value => !value); }}><ProfileAvatar employeeId={user?.id ?? 0} hasPhoto={!!user?.has_profile_photo} fallback={initials} /><span className="profile-copy"><strong>{user?.name}</strong><small>{roleLabel}</small></span><ChevronDown size={15} /></button>
          {open && <div className="profile-menu" role="menu">
            <div className="profile-menu-head"><ProfileAvatar employeeId={user?.id ?? 0} hasPhoto={!!user?.has_profile_photo} fallback={initials} /><div><strong>{user?.name}</strong><span>{user?.email}</span></div></div>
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
