import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, FileX, Link, Loader2 } from 'lucide-react';
import { CaseStatus, Decision, IntegrityStatus } from '../types';

interface StatusBadgeProps {
  type: 'decision' | 'integrity' | 'case_status' | 'anchor';
  value: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ type, value, className = '' }) => {
  if (type === 'decision') {
    const val = value as Decision;
    switch (val) {
      case 'accepte':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold bg-success-bg text-success border border-success/20 ${className}`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Accepté pour le prototype
          </span>
        );
      case 'revision_requise':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold bg-warning-bg text-warning border border-warning/20 ${className}`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Révision requise
          </span>
        );
      case 'rejete':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold bg-danger-bg text-danger border border-danger/20 ${className}`}
          >
            <XCircle className="w-3.5 h-3.5" />
            Rejeté
          </span>
        );
    }
  }

  if (type === 'integrity') {
    const val = value as IntegrityStatus;
    switch (val) {
      case 'valide':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold bg-success-bg text-success border border-success/30 ${className}`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Valide
          </span>
        );
      case 'modifie':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-bold bg-danger-bg text-danger border border-danger shadow-sm animate-pulse ${className}`}
          >
            <XCircle className="w-4 h-4 text-danger" />
            Modifié (Altération détectée !)
          </span>
        );
      case 'manquant':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold bg-danger-bg text-danger border border-danger/30 ${className}`}
          >
            <FileX className="w-3.5 h-3.5" />
            Manquant
          </span>
        );
      case 'non_verifiable':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold bg-warning-bg text-warning border border-warning/30 ${className}`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Non vérifiable
          </span>
        );
    }
  }

  if (type === 'anchor') {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-xs font-medium bg-accent-bg text-accent border border-accent/20 ${className}`}
      >
        <Link className="w-3 h-3 text-accent" />
        Ancré sur Fabric
      </span>
    );
  }

  if (type === 'case_status') {
    const val = value as CaseStatus;
    switch (val) {
      case 'en_attente':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-xs font-medium bg-info-bg text-info border border-info/20 ${className}`}
          >
            <Loader2 className="w-3 h-3" />
            En attente
          </span>
        );
      case 'erreur':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-xs font-medium bg-danger-bg text-danger border border-danger/20 ${className}`}
          >
            <XCircle className="w-3 h-3" />
            Erreur de traitement
          </span>
        );
      case 'en_cours':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-xs font-medium bg-info-bg text-info border border-info/20 ${className}`}
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            En cours
          </span>
        );
      case 'termine':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-xs font-medium bg-success-bg text-success border border-success/20 ${className}`}
          >
            <CheckCircle2 className="w-3 h-3" />
            Terminé
          </span>
        );
      case 'erreur_ancrage':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-xs font-medium bg-danger-bg text-danger border border-danger/20 ${className}`}
          >
            <XCircle className="w-3 h-3" />
            Erreur d'ancrage
          </span>
        );
      case 'rejete':
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-xs font-medium bg-danger-bg text-danger border border-danger/20 ${className}`}
          >
            <XCircle className="w-3 h-3" />
            Rejeté
          </span>
        );
    }
  }

  return <span>{value}</span>;
};
