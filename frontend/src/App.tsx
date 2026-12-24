import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Sidebar } from './components/Sidebar';
import Attendance from './pages/Attendance';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Holidays from './pages/Holidays';
import LeaveManagement from './pages/LeaveManagement';
import Login from './pages/Login';
import PolicyAssistant from './pages/PolicyAssistant';
import ResumeScreening from './pages/ResumeScreening';

function PortalLayout() {
  const { user } = useAuth(); const [menuOpen, setMenuOpen] = useState(false); const location = useLocation();
  if (!user) return <Navigate to="/login" replace />;
  return <div className="portal-shell"><Sidebar role={user.role} open={menuOpen} onClose={() => setMenuOpen(false)} /><div className="portal-main"><Navbar onMenu={() => setMenuOpen(true)} /><main key={location.pathname} className="page-content"><Routes><Route index element={<Dashboard />} /><Route path="employees" element={<Employees />} /><Route path="attendance" element={<Attendance />} /><Route path="leave" element={<LeaveManagement />} /><Route path="holidays" element={<Holidays />} /><Route path="policy" element={<PolicyAssistant />} /><Route path="resumes" element={user.role === 'hr_admin' ? <ResumeScreening /> : <Navigate to="/" replace />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes></main></div></div>;
}

function RouterContent() {
  return <Routes><Route path="/login" element={<Login />} /><Route element={<ProtectedRoute />}><Route path="/*" element={<PortalLayout />} /></Route></Routes>;
}

export default function App() { return <BrowserRouter><AuthProvider><RouterContent /></AuthProvider></BrowserRouter>; }
