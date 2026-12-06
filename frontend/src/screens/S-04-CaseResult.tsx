import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  ArrowLeft,
  Link as LinkIcon,
  Clock,
  FileText,
  Activity,
  Layers,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { CaseDetail } from '../types';
import { api } from '../services/api';
import { StatusBadge } from '../components/C-status-badge';
import { HashDisplay } from '../components/C-hash';
import { PipelineStepper } from '../components/C-pipeline-stepper';
import { ProbabilityBars } from '../components/C-probability-bars';
import { RuleList } from '../components/C-rule-list';
import { ECGViewer } from '../components/C-ecg-viewer';

export const CaseResultScreen: React.FC = () => {
  const { caseRef } = useParams<{ caseRef: string }>();
  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (caseRef) loadCase(caseRef);
  }, [caseRef]);

  const loadCase = async (ref: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      let data = await api.getCase(ref, { light: silent });
      // Le traitement vient de finir : relire le détail complet (reçus Fabric, vérifications).
      if (silent && data && data.status !== 'en_attente' && data.status !== 'en_cours') {
        data = await api.getCase(ref);
      }
      setCaseData(data);
    } catch {
      if (!silent) setCaseData(null);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Le worker traite le cas en arrière-plan : actualiser tant qu'il n'est pas terminé.
  const pending = caseData?.status === 'en_attente' || caseData?.status === 'en_cours';
  useEffect(() => {
    if (!caseRef || !pending) return;
    const timer = window.setInterval(() => loadCase(caseRef, true), 3000);
    return () => window.clearInterval(timer);
  }, [caseRef, pending]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-text-muted">
        Chargement du dossier médical et des preuves blockchain...
      </div>
    );
  }

  if (!caseData) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-text">Dossier introuvable</h2>
        <p className="text-sm text-text-muted">La référence {caseRef} n'existe pas dans le registre.</p>
        <button
          onClick={() => navigate('/cases')}
          className="px-4 py-2 bg-primary text-white rounded text-sm font-semibold"
        >
          Retour à la liste des cas
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/cases')}
            className="p-1.5 rounded-md hover:bg-slate-200 text-text-muted hover:text-text transition-colors"
            title="Retour à la liste"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-text font-mono">{caseData.caseRef}</h1>
              {caseData.decision ? (
                <StatusBadge type="decision" value={caseData.decision} />
              ) : (
                <StatusBadge type="case_status" value={caseData.status} />
              )}
            </div>
            <div className="flex items-center gap-3 text-xs text-text-muted mt-0.5">
              <span>Enregistrement : <strong className="text-text">{caseData.recordName}</strong> ({caseData.format})</span>
              <span>•</span>
              <span className="font-mono">
                {new Date(caseData.createdAt).toLocaleDateString('fr-FR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>
        </div>

        {/* Tab Links & Integrity Button */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/cases/${caseData.caseRef}/provenance`}
            className="px-3 py-1.5 bg-accent-bg text-accent hover:bg-accent/20 border border-accent/30 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <LinkIcon className="w-3.5 h-3.5" />
            Provenance Fabric
          </Link>

          <Link
            to={`/cases/${caseData.caseRef}/integrity`}
            className="px-3 py-1.5 bg-primary text-white hover:bg-primary-hover rounded text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            Vérifier l'intégrité
          </Link>

          <Link
            to={`/cases/${caseData.caseRef}/logs`}
            className="px-3 py-1.5 bg-background text-text-muted hover:text-text border border-border rounded text-xs font-medium transition-colors"
          >
            Journal agents
          </Link>
        </div>
      </div>

      {/* Decision Banner (Display per Design Brief §8 / §19) */}
      <div
        className={`p-5 rounded-lg border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          caseData.decision === 'accepte'
            ? 'bg-success-bg/80 border-success text-success'
            : caseData.decision === 'revision_requise'
            ? 'bg-warning-bg/80 border-warning text-warning'
            : caseData.decision === 'rejete'
            ? 'bg-danger-bg/80 border-danger text-danger'
            : caseData.status === 'erreur' || caseData.status === 'erreur_ancrage'
            ? 'bg-danger-bg/80 border-danger text-danger'
            : 'bg-info-bg/80 border-info text-info'
        }`}
      >
        <div>
          <div className="text-xs uppercase tracking-wider font-semibold opacity-80 mb-1">
            Résultat du Prototype Pédagogique
          </div>
          <div className="text-2xl md:text-3xl font-bold tracking-tight">
            {caseData.decision === 'accepte' && 'Accepté pour le prototype'}
            {caseData.decision === 'revision_requise' && 'Révision requise (Vérification manuelle)'}
            {caseData.decision === 'rejete' && 'Rejeté par le validateur'}
            {!caseData.decision && pending && 'Analyse en cours…'}
            {!caseData.decision && caseData.status === 'erreur' && 'Échec du traitement'}
            {!caseData.decision && caseData.status === 'erreur_ancrage' && "Échec de l'ancrage"}
          </div>
          <div className="text-xs mt-1.5 opacity-90">
            {caseData.validation?.summary ||
              (pending ? 'Le worker traite le cas ; cette page se met à jour automatiquement.' : '') ||
              'Analyse terminée.'}
          </div>
        </div>

        <div className="text-right flex-shrink-0 font-mono text-xs">
          <div className="font-bold text-base">
            Classe : {caseData.prediction?.predictedClass || '—'}
          </div>
          <div className="opacity-90">
            Confiance : {caseData.prediction?.confidence ? `${Math.round(caseData.prediction.confidence * 100)} %` : '—'}
          </div>
        </div>
      </div>

      {/* Main Grid: 8/12 (ECG) and 4/12 (IA & Validation) per Design Brief §19 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (8 cols): 12-Lead ECG Viewer */}
        <div className="lg:col-span-8 space-y-6">
          <ECGViewer signal={caseData.signalData} recordName={caseData.recordName} />

          {/* Medical Report Card */}
          {caseData.medicalReportSnippet && (
            <div className="bg-surface p-4 rounded-lg border border-border shadow-1 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-text">
                <FileText className="w-4 h-4 text-primary" />
                <span>Rapport médical associé (désidentifié)</span>
              </div>
              <p className="text-xs text-text-muted bg-background p-3 rounded border border-border italic">
                « {caseData.medicalReportSnippet} »
              </p>
            </div>
          )}
        </div>

        {/* Right Column (4 cols): Prediction, Validation Rules, Explanation */}
        <div className="lg:col-span-4 space-y-6">
          {/* Prediction Card */}
          <div className="bg-surface p-4 rounded-lg border border-border shadow-1 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-text">
                <Sparkles className="w-4 h-4 text-primary" />
                <span>Prédiction IA (CNN 1D)</span>
              </div>
              <span className="text-[11px] font-mono text-text-muted">v1.0.0</span>
            </div>

            {caseData.prediction ? (
              <ProbabilityBars
                probabilities={caseData.prediction.probabilities}
                predictedClass={caseData.prediction.predictedClass}
                threshold={0.7}
              />
            ) : (
              <div className="text-xs text-text-muted">En attente de prédiction...</div>
            )}
          </div>

          {/* Validation Rules Card */}
          <div className="bg-surface p-4 rounded-lg border border-border shadow-1 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-text">
                <ShieldCheck className="w-4 h-4 text-primary" />
                <span>Contrôles de Validation (R1–R5)</span>
              </div>
              <span className="text-xs font-semibold text-success">5 règles</span>
            </div>

            {caseData.validation ? (
              <RuleList rules={caseData.validation.rules} />
            ) : (
              <div className="text-xs text-text-muted">Contrôles en cours...</div>
            )}
          </div>

          {/* Explanation Card */}
          {caseData.explanation && (
            <div className="bg-surface p-4 rounded-lg border border-border shadow-1 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-text">
                <Layers className="w-4 h-4 text-primary" />
                <span>Explication de l'IA</span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                {caseData.explanation.text}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Stepper (7 LangGraph agents) */}
      <PipelineStepper steps={caseData.steps} />

      {/* Traceability Table (7 artifacts anchored on Fabric) */}
      <div className="bg-surface rounded-lg border border-border shadow-1 overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-text flex items-center gap-2">
              <LinkIcon className="w-4 h-4 text-accent" />
              Traçabilité et Preuves Cryptographiques (Hyperledger Fabric)
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              Les 7 artefacts générés par le pipeline sont horodatés et scellés sur la blockchain.
            </p>
          </div>
          <Link
            to={`/cases/${caseData.caseRef}/integrity`}
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
          >
            Tester l'intégrité →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-background border-b border-border text-text-muted font-semibold">
              <tr>
                <th className="px-4 py-2.5">Étape / Type</th>
                <th className="px-4 py-2.5">Empreinte SHA-256</th>
                <th className="px-4 py-2.5">Transaction Fabric</th>
                <th className="px-4 py-2.5">Agent émetteur</th>
                <th className="px-4 py-2.5">Horodatage</th>
                <th className="px-4 py-2.5 text-right">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {caseData.artifacts.map((art) => (
                <tr key={art.artifactId} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-text capitalize">
                    {art.artifactType}
                  </td>
                  <td className="px-4 py-2.5">
                    <HashDisplay value={art.sha256} type="hash" />
                  </td>
                  <td className="px-4 py-2.5">
                    <HashDisplay value={art.txId} type="tx" showIcon />
                  </td>
                  <td className="px-4 py-2.5 font-mono text-text-muted">
                    {art.creatorId} ({art.creatorMspId})
                  </td>
                  <td className="px-4 py-2.5 font-mono text-text-muted">
                    {new Date(art.txTimestamp).toLocaleTimeString('fr-FR')}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <StatusBadge type="anchor" value="ancre" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
