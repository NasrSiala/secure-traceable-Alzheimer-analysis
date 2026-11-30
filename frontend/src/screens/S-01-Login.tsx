import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeartPulse, Link as LinkIcon, ShieldCheck, Lock, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginScreen: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    try {
      await login(email);
      navigate('/cases');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (presetEmail: string) => {
    setLoading(true);
    try {
      await login(presetEmail);
      navigate('/cases');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4">
      {/* Centered card 400px per Design Brief §19 */}
      <div className="w-full max-w-[420px] bg-surface rounded-xl border border-border shadow-2 p-8">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center text-primary mb-3">
            <HeartPulse className="w-8 h-8 text-primary" />
            <LinkIcon className="w-6 h-6 text-accent -ml-2" />
          </div>
          <h1 className="text-2xl font-bold text-text tracking-tight">SAAMSTIAHF</h1>
          <p className="text-xs text-text-muted mt-1">
            Système Agentique d'Analyse Médicale Sécurisée & Traçable par IA et Hyperledger Fabric
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-text mb-1">Adresse e-mail</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-text-muted absolute left-3 top-3" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="votre.email@saam.local"
                className="w-full pl-9 pr-3 py-2 border border-border-strong rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text mb-1">Mot de passe</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-text-muted absolute left-3 top-3" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-9 pr-3 py-2 border border-border-strong rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-primary hover:bg-primary-hover text-white text-sm font-semibold rounded-md shadow-sm transition-colors flex items-center justify-center gap-2"
          >
            {loading ? 'Connexion en cours...' : 'Se connecter'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Quick Demo Logins */}
        <div className="mt-6 pt-6 border-t border-border">
          <p className="text-xs text-center text-text-muted font-medium mb-3">
            Accès rapide pour la démonstration du jury :
          </p>
          <div className="grid grid-cols-1 gap-2">
            <button
              onClick={() => quickLogin('operator@saam.local')}
              className="py-1.5 px-3 bg-background hover:bg-primary/10 hover:text-primary border border-border rounded text-xs font-medium text-left transition-colors flex items-center justify-between"
            >
              <span>Opérateur (Saisie & Traitement)</span>
              <span className="font-mono text-[11px] text-text-muted">operator@saam.local</span>
            </button>
            <button
              onClick={() => quickLogin('auditor@saam.local')}
              className="py-1.5 px-3 bg-background hover:bg-accent/10 hover:text-accent border border-border rounded text-xs font-medium text-left transition-colors flex items-center justify-between"
            >
              <span>Auditeur (Org2 Vérification)</span>
              <span className="font-mono text-[11px] text-text-muted">auditor@saam.local</span>
            </button>
            <button
              onClick={() => quickLogin('admin@saam.local')}
              className="py-1.5 px-3 bg-background hover:bg-slate-200 border border-border rounded text-xs font-medium text-left transition-colors flex items-center justify-between"
            >
              <span>Administrateur (Complet)</span>
              <span className="font-mono text-[11px] text-text-muted">admin@saam.local</span>
            </button>
          </div>
        </div>

        <div className="mt-6 text-center">
          <span className="text-[11px] text-text-muted">
            Projet GI3 Blockchain · Année Universitaire 2026
          </span>
        </div>
      </div>
    </div>
  );
};
