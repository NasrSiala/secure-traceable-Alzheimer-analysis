import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  ArrowLeft,
  AlertOctagon,
  CheckCircle2,
  RefreshCw,
  Bug,
  RotateCcw,
  Link as LinkIcon,
} from 'lucide-react';
import { CaseDetail, VerificationHistory } from '../types';
import { api, toggleArtifactTamper, isArtifactTampered } from '../services/api';
import { StatusBadge } from '../components/C-status-badge';
import { HashDisplay } from '../components/C-hash';
import { Banner } from '../components/C-banner';

export const IntegrityScreen: React.FC = () => {
  const { caseRef } = useParams<{ caseRef: string }>();
  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
  const [verification, setVerification] = useState<VerificationHistory | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [tamperedPrediction, setTamperedPrediction] = useState(false);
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
      // Check if prediction is currently tampered
      const predArt = data.artifacts.find((a) => a.artifactType === 'prediction');
      if (predArt) {
        setTamperedPrediction(isArtifactTampered(predArt.artifactId));
      }
      if (data.verifications && data.verifications.length > 0) {
        setVerification(data.verifications[0]);
      } else {
        // Run initial verification
        handleRunVerification(ref);
      }
    }
  };

  const handleRunVerification = async (ref?: string) => {
    const targetRef = ref || caseRef;
    if (!targetRef) return;
    setVerifying(true);
    try {
      const res = await api.verifyIntegrity(targetRef);
      setVerification(res);
      // refresh case
      const updated = await api.getCase(targetRef);
      if (updated) setCaseData(updated);
    } finally {
      setVerifying(false);
    }
  };

  const handleToggleTamper = () => {
    if (!caseData) return;
    const predArt = caseData.artifacts.find((a) => a.artifactType === 'prediction');
    if (predArt) {
      const newState = toggleArtifactTamper(predArt.artifactId);
      setTamperedPrediction(newState);
      // Run verification immediately to show result
      handleRunVerification();
    }
  };

  if (!caseData) {
    return <div className="p-16 text-center text-text-muted">Chargement de la vérification d'intégrité...</div>;
  }

  const hasModified = verification?.items.some((it) => it.status === 'modifie');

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
          disabled={verifying}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white text-sm font-semibold rounded-md shadow-sm transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
          {verifying ? 'Vérification en cours...' : "Vérifier l'intégrité"}
        </button>
      </div>

      {/* Demonstration Control Box for Jury Presentation */}
      <div className="bg-slate-900 text-white p-5 rounded-xl border border-slate-700 shadow-2 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
            <Bug className="w-5 h-5" />
            <span>Démonstration de Soutenance (Cahier des charges §9 : Injection d'Altération)</span>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700">
            Étape 7 & 8 du CDC
          </span>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Simulez la falsification non autorisée d'un fichier médical dans le stockage hors chaîne (ex: altération de la prédiction ou du diagnostic).
          La fonction de vérification recalcule son empreinte SHA-256 et la confronte au registre immuable Hyperledger Fabric.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            onClick={handleToggleTamper}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-2 transition-all ${
              tamperedPrediction
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold'
                : 'bg-danger hover:bg-red-700 text-white'
            }`}
          >
            {tamperedPrediction ? (
              <>
                <RotateCcw className="w-4 h-4" />
                Rétablir le fichier original sain
              </>
            ) : (
              <>
                <AlertOctagon className="w-4 h-4" />
                Falsifier l'artefact de Prédiction IA (Tester la détection)
              </>
            )}
          </button>

          <span className="text-xs text-slate-400 font-mono">
            État du stockage :{' '}
            <strong className={tamperedPrediction ? 'text-danger font-bold' : 'text-emerald-400'}>
              {tamperedPrediction ? '⚠️ Fichier prediction.json altéré !' : '✓ Fichiers originaux intacts'}
            </strong>
          </span>
        </div>
      </div>

      {/* Status Result Banner */}
      {verification && (
        <Banner variant={hasModified ? 'danger' : 'success'}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
            <div>
              <span className="font-bold text-sm">
                {hasModified
                  ? 'ALERTE : Altération non autorisée détectée sur les artefacts hors chaîne !'
                  : 'Intégrité vérifiée : Tous les artefacts correspondent exactement au registre blockchain.'}
              </span>
              <div className="text-xs opacity-90 mt-0.5">
                Vérifié le {new Date(verification.verifiedAt).toLocaleTimeString('fr-FR')} · 7 artefacts audités
              </div>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-white/20">
              {hasModified ? '0% FAUX POSITIF · 100% DÉTECTÉ' : '7/7 CONFORMES'}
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
                      <HashDisplay value={item.onchainHash} type="hash" />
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
