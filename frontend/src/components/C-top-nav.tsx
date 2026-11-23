import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { HeartPulse, Link as LinkIcon, Shield, User as UserIcon, LogOut, Info, PlusCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

export const TopNav: React.FC = () => {
  const { user, role, switchRole, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 bg-surface border-b border-border shadow-sm">
      {/* Disclaimer sub-banner */}
      <div className="bg-info-bg/70 text-info border-b border-info/20 px-4 py-1 text-center text-xs font-medium flex items-center justify-center gap-2">
        <Info className="w-3.5 h-3.5" />
        <span>Prototype pédagogique universitaire — Ne constitue pas un diagnostic médical autonome.</span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        {/* Brand / Logo */}
        <div className="flex items-center gap-6">
          <NavLink to="/cases" className="flex items-center gap-2 font-bold text-lg text-primary tracking-tight">
            <div className="flex items-center text-primary">
              <HeartPulse className="w-5 h-5 text-primary" />
              <LinkIcon className="w-4 h-4 text-accent -ml-1.5" />
            </div>
            <span>SAAMSTIAHF</span>
          </NavLink>

          {/* Navigation links */}
          <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
            <NavLink
              to="/cases"
              end
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-md transition-colors ${
                  isActive
                    ? 'text-primary bg-primary/10 font-semibold border-b-2 border-primary'
                    : 'text-text-muted hover:text-text hover:bg-background'
                }`
              }
            >
              Liste des cas
            </NavLink>

            {role !== 'auditor' && (
              <NavLink
                to="/cases/new"
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 ${
                    isActive
                      ? 'text-primary bg-primary/10 font-semibold border-b-2 border-primary'
                      : 'text-text-muted hover:text-text hover:bg-background'
                  }`
                }
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Nouveau cas
              </NavLink>
            )}

            {role === 'admin' && (
              <NavLink
                to="/admin/users"
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 ${
                    isActive
                      ? 'text-primary bg-primary/10 font-semibold border-b-2 border-primary'
                      : 'text-text-muted hover:text-text hover:bg-background'
                  }`
                }
              >
                <Shield className="w-3.5 h-3.5" />
                Administration
              </NavLink>
            )}

            <NavLink
              to="/about"
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-md transition-colors ${
                  isActive
                    ? 'text-primary bg-primary/10 font-semibold border-b-2 border-primary'
                    : 'text-text-muted hover:text-text hover:bg-background'
                }`
              }
            >
              À propos
            </NavLink>
          </nav>
        </div>

        {/* Right side controls: Role Switcher & User session */}
        <div className="flex items-center gap-3">
          {/* Role switcher for live presentation demo */}
          <div className="flex items-center gap-1.5 bg-background border border-border px-2 py-1 rounded text-xs">
            <span className="text-text-muted text-[11px] font-medium hidden sm:inline">Rôle actif :</span>
            <select
              value={role}
              onChange={(e) => switchRole(e.target.value as UserRole)}
              className="bg-transparent font-semibold text-primary focus:outline-none cursor-pointer"
              title="Changer de rôle pour tester les droits d'accès"
            >
              <option value="operator">Opérateur (Saisie & Traitement)</option>
              <option value="auditor">Auditeur Org2 (Audit seul)</option>
              <option value="admin">Administrateur (Complet)</option>
            </select>
          </div>

          {/* User info */}
          <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-border text-xs">
            <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold">
              <UserIcon className="w-4 h-4" />
            </div>
            <div className="truncate max-w-[140px]">
              <div className="font-semibold text-text truncate">{user?.fullName || 'Utilisateur'}</div>
              <div className="text-[10px] text-text-muted font-mono">{role.toUpperCase()}</div>
            </div>
          </div>

          {/* Logout */}
          <button
            onClick={handleLogout}
            className="p-1.5 text-text-muted hover:text-danger rounded hover:bg-danger-bg transition-colors"
            title="Se déconnecter"
            aria-label="Se déconnecter"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
