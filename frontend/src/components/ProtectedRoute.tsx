import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loading } from './ui';

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Restoring your session..." />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}
