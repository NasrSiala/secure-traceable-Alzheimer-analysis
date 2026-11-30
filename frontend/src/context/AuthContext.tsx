import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '../types';
import { api } from '../services/api';
import { MOCK_USERS } from '../services/mockData';

interface AuthContextType {
  user: User | null;
  role: UserRole;
  isAuthenticated: boolean;
  login: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  switchRole: (role: UserRole) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => api.getCurrentUser() || MOCK_USERS[1]); // Default to operator for quick start

  const role: UserRole = user?.role || 'operator';
  const isAuthenticated = !!user;

  const login = async (email: string) => {
    const res = await api.login(email);
    setUser(res.user);
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  const switchRole = (newRole: UserRole) => {
    const target = MOCK_USERS.find((u) => u.role === newRole) || {
      id: `u-${newRole}`,
      email: `${newRole}@saam.local`,
      fullName: `Utilisateur ${newRole.toUpperCase()}`,
      role: newRole,
      isActive: true,
      lastLoginAt: new Date().toISOString(),
    };
    sessionStorage.setItem('saam_current_user', JSON.stringify(target));
    setUser(target);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        isAuthenticated,
        login,
        logout,
        switchRole,
      }}
    >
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
