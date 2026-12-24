import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, TOKEN_KEY } from '../services/api';
import type { User } from '../types';

interface AuthValue { user: User | null; loading: boolean; signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void>; setUser: (user: User) => void }
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const unauthorized = () => setUser(null);
    window.addEventListener('hrms:unauthorized', unauthorized);
    if (localStorage.getItem(TOKEN_KEY)) api.me().then(setUser).catch(() => setUser(null)).finally(() => setLoading(false));
    else setLoading(false);
    return () => window.removeEventListener('hrms:unauthorized', unauthorized);
  }, []);
  const signIn = useCallback(async (email: string, password: string) => { const result = await api.login(email, password); localStorage.setItem(TOKEN_KEY, result.access_token); setUser(result.user); }, []);
  const signOut = useCallback(async () => { try { await api.logout(); } finally { localStorage.removeItem(TOKEN_KEY); setUser(null); } }, []);
  const value = useMemo(() => ({ user, loading, signIn, signOut, setUser }), [user, loading, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be used inside AuthProvider'); return value; }
