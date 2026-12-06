import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Home } from 'lucide-react';

interface ErrorScreenProps {
  code?: 403 | 404 | 502;
  message?: string;
}

export const ErrorScreen: React.FC<ErrorScreenProps> = ({ code = 404, message }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const title = code === 403 ? 'Accès Refusé (403)' : code === 502 ? 'Passerelle Blockchain Indisponible (502)' : 'Page Introuvable (404)';
  const desc = message || (code === 403
    ? "Votre rôle actuel ne vous autorise pas à accéder à cette fonctionnalité."
    : code === 502
    ? "Le pair Hyperledger Fabric ou la passerelle ledger-gateway ne répond pas."
    : `La ressource demandée (${location.pathname}) n'existe pas ou a été déplacée.`);

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center text-center p-6 space-y-4">
      <div className="w-14 h-14 rounded-full bg-danger-bg text-danger flex items-center justify-center">
        <AlertTriangle className="w-7 h-7" />
      </div>
      <h1 className="text-2xl font-bold text-text">{title}</h1>
      <p className="text-sm text-text-muted max-w-md">{desc}</p>
      <div className="pt-2 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="px-4 py-2 border border-border rounded-md text-sm font-medium hover:bg-slate-100 flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Page précédente
        </button>
        <button
          onClick={() => navigate('/cases')}
          className="px-4 py-2 bg-primary text-white rounded-md text-sm font-semibold hover:bg-primary-hover flex items-center gap-2"
        >
          <Home className="w-4 h-4" />
          Liste des cas
        </button>
      </div>
    </div>
  );
};
