import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Terminal, Clock, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import { CaseDetail, AgentLog } from '../types';
import { api } from '../services/api';

export const AgentLogsScreen: React.FC = () => {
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
    return <div className="p-16 text-center text-text-muted">Chargement du journal des agents...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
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
            <h1 className="text-2xl font-bold text-text">Journal d'Exécution des Agents</h1>
            <span className="font-mono text-sm px-2 py-0.5 rounded bg-background border border-border text-primary font-semibold">
              {caseData.caseRef}
            </span>
          </div>
          <p className="text-xs text-text-muted mt-0.5">
            Traces détaillées du graphe d'orchestration LangGraph (`orchestrator` et 7 agents spécialisés).
          </p>
        </div>
      </div>

      {/* Terminal-like log viewer */}
      <div className="bg-slate-950 text-slate-100 rounded-lg border border-slate-800 shadow-2 overflow-hidden font-mono text-xs">
        <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-400">
            <Terminal className="w-4 h-4 text-primary" />
            <span>saam-agent-pipeline.log</span>
          </div>
          <span className="text-[11px] text-slate-500">
            {caseData.logs.length} événements enregistrés
          </span>
        </div>

        <div className="p-4 space-y-3 max-h-[600px] overflow-y-auto divide-y divide-slate-800/60">
          {caseData.logs.map((log) => (
            <div key={log.id} className="pt-2 first:pt-0 flex items-start gap-3">
              <span className="text-slate-500 flex-shrink-0 select-none">
                {new Date(log.timestamp).toLocaleTimeString('fr-FR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>

              <span className="px-1.5 py-0.2 rounded bg-primary/20 text-blue-400 text-[10px] uppercase font-bold flex-shrink-0">
                {log.agentName}
              </span>

              <div className="flex-1 text-slate-200">
                <span className="text-slate-400 mr-2">[{log.stepName}]</span>
                <span>{log.message}</span>
                {log.durationMs && (
                  <span className="text-emerald-400 ml-2 text-[11px]">
                    ({log.durationMs} ms)
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
