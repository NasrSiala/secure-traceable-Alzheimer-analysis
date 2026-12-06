import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  Link as LinkIcon,
} from 'lucide-react';
import { CaseDetail, VerificationHistory } from '../types';
import { api } from '../services/api';
import { StatusBadge } from '../components/C-status-badge';
import { HashDisplay } from '../components/C-hash';
import { Banner } from '../components/C-banner';

export const IntegrityScreen: React.FC = () => {
  const { caseRef } = useParams<{ caseRef: string }>();
  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
  const [verification, setVerification] = useState<VerificationHistory | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (caseRef) {
      loadData(caseRef);
    }
  }, [caseRef]);

  const loadData = async (ref: string) => {
    const data = await api.getCase(ref);
    if (data) {
      setCaseData(data);
      // Aucune vérification automatique : le contrôle est lancé par le bouton (App Flow S-06).
      if (data.verifications && data.verifications.length > 0) {
        setVerification(data.verifications[0]);
      }
    }
  };

  const handleRunVerification = async (ref?: string) => {
    const targetRef = ref || caseRef;
    if (!targetRef) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await api.verifyIntegrity(targetRef);
      setVerification(res);
      // refresh case
      const updated = await api.getCase(targetRef);
      if (updated) setCaseData(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'La vérification a échoué. Réessayer.');
    } finally {
      setVerifying(false);
    }
  };

  if (!caseData) {
    return <div className="p-16 text-center text-text-muted">Chargement de la vérification d'intégrité...</div>;
  }

  const pending = caseData.status === 'en_attente' || caseData.status === 'en_cours';
  const hasModified = verification?.items.some((it) => it.status === 'modifie');
  const hasIssue = verification?.items.some((it) => it.status !== 'valide');
  const total = verification?.items.length ?? 0;
  const conformes = verification?.items.filter((it) => it.status === 'valide').length ?? 0;
  const modifies = verification?.items.filter((it) => it.status === 'modifie').length ?? 0;
  const ledgerDown = verification?.ledgerReachable === false;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(`/cases/${caseRef}`)}
            className="p-1.5 rounded-md hover:bg-slate-200 text-text-muted hover:text-text transition-colors"
            title="Retour au cas"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-text">Vérification d'Intégrité Cryptographique</h1>
              <span className="font-mono text-sm px-2 py-0.5 rounded bg-background border border-border text-primary font-semibold">
                {caseData.caseRef}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              Comparaison entre les empreintes enregistrées sur Hyperledger Fabric et le recalcul SHA-256 hors chaîne.
            </p>
          </div>
        </div>

        <button
          onClick={() => handleRunVerification()}
          disabled={verifying || pending}
          title={pending ? 'Disponible lorsque le traitement est terminé.' : undefined}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white text-sm font-semibold rounded-md shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
          {verifying ? 'Vérification en cours…' : "Vérifier l'intégrité"}
        </button>
      </div>

      {error && (
        <div role="alert">
          <Banner variant="danger">{error}</Banner>
        </div>
      )}

      {ledgerDown && (
        <Banner variant="warning">
          Registre blockchain injoignable : les artefacts sont « Non vérifiable ». Le résultat est enregistré ; réessayer
          lorsque le réseau Fabric est disponible.
        </Banner>
      )}

      {/* Status Result Banner */}
      {verification && verification.items.length > 0 && !ledgerDown && (
        <Banner variant={hasIssue ? 'danger' : 'success'}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
            <div>
              <span className="font-bold text-sm">
                {hasModified
                  ? 'ALERTE : Altération non autorisée détectée sur les artefacts hors chaîne !'
                  : hasIssue
                    ? 'Vérification incomplète : des artefacts sont manquants ou non vérifiables.'
                    : 'Intégrité vérifiée : Tous les artefacts correspondent exactement au registre blockchain.'}
              </span>
              <div className="text-xs opacity-90 mt-0.5">
                Vérifié le {new Date(verification.verifiedAt).toLocaleTimeString('fr-FR')} · {total} artefacts audités
              </div>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-white/20">
              {conformes} valide(s), {modifies} modifié(s) · {conformes}/{total}
            </span>
          </div>
        </Banner>
      )}

      {/* Verification Items Table */}
      <div className="bg-surface rounded-lg border border-border shadow-1 overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text">
            Audit Détaillé Artefact par Artefact (Recalcul SHA-256 vs Hyperledger Fabric)
          </h3>
          <span className="text-xs font-mono text-text-muted">Algorithme SHA-256</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-background border-b border-border text-text-muted font-semibold">
              <tr>
                <th className="px-4 py-3">Artefact</th>
                <th className="px-4 py-3">Empreinte sur la Blockchain (Fabric)</th>
                <th className="px-4 py-3">Empreinte Recalculée (Stockage Hors Chaîne)</th>
                <th className="px-4 py-3 text-right">Statut d'Intégrité</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {verification?.items.map((item) => {
                const isTampered = item.status === 'modifie';

                return (
                  <tr
                    key={item.artifactId}
                    className={`transition-colors ${
                      isTampered
                        ? 'bg-danger-bg/70 hover:bg-danger-bg font-medium'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-3 font-semibold text-text capitalize">
                      {item.artifactType}
                      {isTampered && (
                        <span className="ml-2 px-1.5 py-0.5 bg-danger text-white rounded text-[10px] uppercase font-bold animate-pulse">
                          Cible
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {item.onchainHash ? (
                        <HashDisplay value={item.onchainHash} type="hash" />
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {item.calculatedHash ? (
                        <div className="flex items-center gap-1.5">
                          <HashDisplay
                            value={item.calculatedHash}
                            type="hash"
                            className={isTampered ? 'border-danger text-danger font-bold' : ''}
                          />
                          {isTampered && (
                            <span className="text-[11px] text-danger font-bold">≠ Registre</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-danger font-semibold">Fichier absent</span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <StatusBadge type="integrity" value={item.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
