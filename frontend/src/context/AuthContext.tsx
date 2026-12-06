import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '../types';
import { api } from '../services/api';

interface AuthContextType {
  user: User | null;
  role: UserRole;
  isAuthenticated: boolean;
  /** Faux tant que la session n'a pas été restaurée depuis le cookie refresh. */
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    api.restoreSession().then((restored) => {
      if (!active) return;
      setUser(restored);
      setReady(true);
    });
    const onExpired = () => setUser(null);
    window.addEventListener('saam:session-expired', onExpired);
    return () => {
      active = false;
      window.removeEventListener('saam:session-expired', onExpired);
    };
  }, []);

  const role: UserRole = user?.role || 'operator';

  const login = async (email: string, password: string) => {
    setUser(await api.login(email, password));
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, role, isAuthenticated: !!user, ready, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
