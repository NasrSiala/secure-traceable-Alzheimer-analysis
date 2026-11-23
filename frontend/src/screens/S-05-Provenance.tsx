import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Link as LinkIcon, ShieldCheck, Activity } from 'lucide-react';
import { CaseDetail } from '../types';
import { api } from '../services/api';
import { ProvenanceTimeline } from '../components/C-provenance-timeline';

export const ProvenanceScreen: React.FC = () => {
  const { caseRef } = useParams<{ caseRef: string }>();
  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (caseRef) loadCase(caseRef);
  }, [caseRef]);

  const loadCase = async (ref: string) => {
    setLoading(true);
    try {
      const data = await api.getCase(ref);
      setCaseData(data);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !caseData) {
    return <div className="p-16 text-center text-text-muted">Chargement de la chaîne de provenance...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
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
              <h1 className="text-2xl font-bold text-text">Chaîne de Provenance Blockchain</h1>
              <span className="font-mono text-sm px-2 py-0.5 rounded bg-background border border-border text-primary font-semibold">
                {caseData.caseRef}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              Historique immuable extrait directement du registre Hyperledger Fabric (Canal medtrace).
            </p>
          </div>
        </div>

        <Link
          to={`/cases/${caseRef}/integrity`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white text-xs font-semibold rounded hover:bg-primary-hover shadow-sm"
        >
          <ShieldCheck className="w-4 h-4" />
          Vérifier l'intégrité
        </Link>
      </div>

      {/* Provenance Timeline */}
      <div className="bg-surface p-6 rounded-lg border border-border shadow-1">
        <ProvenanceTimeline artifacts={caseData.artifacts} />
      </div>
    </div>
  );
};
