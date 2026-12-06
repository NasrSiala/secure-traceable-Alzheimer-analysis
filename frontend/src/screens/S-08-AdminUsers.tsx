import React, { useEffect, useState } from 'react';
import { Check, ArrowLeft } from 'lucide-react';
import { User } from '../types';
import { api } from '../services/api';
import { Banner } from '../components/C-banner';
import { useNavigate } from 'react-router-dom';

export const AdminUsersScreen: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await api.getUsers();
      setUsers(data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/cases')}
            className="p-1.5 rounded-md hover:bg-slate-200 text-text-muted hover:text-text transition-colors"
            title="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-text">Administration des Utilisateurs</h1>
            <p className="text-sm text-text-muted mt-0.5">
              Gestion des comptes et des permissions d'accès (RBAC) pour la plateforme SAAMSTIAHF.
            </p>
          </div>
        </div>

      </div>

      <Banner variant="info">
        Les comptes sont créés par le script de seed (`scripts/seed.py`) ; aucune route d'administration des comptes n'existe en v1. Seul le compte connecté est affiché.
      </Banner>

      <div className="bg-surface rounded-lg border border-border shadow-1 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-background border-b border-border text-xs text-text-muted font-semibold">
            <tr>
              <th className="px-4 py-3">Nom complet</th>
              <th className="px-4 py-3">Adresse e-mail</th>
              <th className="px-4 py-3">Rôle attribué</th>
              <th className="px-4 py-3">Dernière connexion</th>
              <th className="px-4 py-3 text-right">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-text text-xs">
                  {u.fullName}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-text-muted">
                  {u.email}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold capitalize ${
                      u.role === 'admin'
                        ? 'bg-slate-900 text-white'
                        : u.role === 'auditor'
                        ? 'bg-accent-bg text-accent border border-accent/20'
                        : 'bg-primary/10 text-primary border border-primary/20'
                    }`}
                  >
                    {u.role}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-text-muted">
                  {u.lastLoginAt
                    ? new Date(u.lastLoginAt).toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <span className="inline-flex items-center gap-1 text-xs text-success font-medium">
                    <Check className="w-3.5 h-3.5" />
                    Actif
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
