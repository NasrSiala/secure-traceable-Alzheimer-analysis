import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, Search, Filter, FileText, ArrowRight, Activity, ShieldCheck } from 'lucide-react';
import { CaseItem, CaseStatus } from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/C-status-badge';

export const CaseListScreen: React.FC = () => {
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const { role } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    loadCases();
  }, []);

  const loadCases = async () => {
    setLoading(true);
    try {
      const data = await api.getCases();
      setCases(data);
    } catch {
      setCases([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredCases = cases.filter((c) => {
    const matchesSearch =
      c.caseRef.toLowerCase().includes(search.toLowerCase()) ||
      c.recordName.toLowerCase().includes(search.toLowerCase()) ||
      (c.predictedClass && c.predictedClass.toLowerCase().includes(search.toLowerCase()));

    if (!matchesSearch) return false;
    if (statusFilter === 'all') return true;
    return c.status === statusFilter || c.decision === statusFilter;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Screen Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text">Dossiers d'Analyse Médicale</h1>
          <p className="text-sm text-text-muted mt-1">
            Signaux ECG PTB-XL analysés par IA, validés et ancrés sur Hyperledger Fabric.
          </p>
        </div>

        {role !== 'auditor' && (
          <button
            onClick={() => navigate('/cases/new')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white text-sm font-semibold rounded-md shadow-sm transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            Nouveau cas
          </button>
        )}
      </div>

      {/* Filters & Search */}
      <div className="bg-surface p-4 rounded-lg border border-border shadow-1 flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par réf., enregistrement..."
            className="w-full pl-9 pr-3 py-1.5 border border-border-strong rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto text-xs">
          <Filter className="w-3.5 h-3.5 text-text-muted flex-shrink-0" />
          <span className="text-text-muted flex-shrink-0">Filtrer :</span>

          {[
            { id: 'all', label: 'Tous' },
            { id: 'accepte', label: 'Acceptés' },
            { id: 'revision_requise', label: 'Révision requise' },
            { id: 'en_cours', label: 'En cours' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1 rounded font-medium transition-colors flex-shrink-0 ${
                statusFilter === f.id
                  ? 'bg-primary text-white'
                  : 'bg-background hover:bg-slate-200 text-text-muted'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Case Table */}
      <div className="bg-surface rounded-lg border border-border shadow-1 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-text-muted">Chargement des cas...</div>
        ) : filteredCases.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <FileText className="w-10 h-10 text-text-muted mx-auto" />
            <h3 className="text-sm font-semibold text-text">Aucun dossier trouvé</h3>
            <p className="text-xs text-text-muted">
              {role !== 'auditor'
                ? 'Commencez par téléverser un nouvel enregistrement ECG.'
                : 'Aucun enregistrement ne correspond aux critères de recherche.'}
            </p>
            {role !== 'auditor' && (
              <button
                onClick={() => navigate('/cases/new')}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white text-xs font-semibold rounded"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Créer un cas
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-background border-b border-border text-xs text-text-muted font-semibold">
                <tr>
                  <th className="px-4 py-3">Référence du cas</th>
                  <th className="px-4 py-3">Fichier / Signal</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Prédiction IA</th>
                  <th className="px-4 py-3">Confiance</th>
                  <th className="px-4 py-3">Décision</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredCases.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => navigate(`/cases/${c.caseRef}`)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono font-medium text-primary text-xs">
                      {c.caseRef}
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-medium text-text text-xs">{c.recordName}</div>
                      <div className="text-[11px] text-text-muted font-mono">{c.format}</div>
                    </td>

                    <td className="px-4 py-3 text-xs text-text-muted font-mono">
                      {new Date(c.createdAt).toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>

                    <td className="px-4 py-3 text-xs">
                      {c.predictedClass ? (
                        <span className="font-semibold text-text px-2 py-0.5 rounded bg-background border border-border">
                          {c.predictedClass}
                        </span>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono text-xs">
                      {c.confidence !== undefined ? `${Math.round(c.confidence * 100)} %` : '—'}
                    </td>

                    <td className="px-4 py-3">
                      {c.decision ? (
                        <StatusBadge type="decision" value={c.decision} />
                      ) : (
                        <StatusBadge type="case_status" value={c.status} />
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/cases/${c.caseRef}`);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover"
                      >
                        Consulter
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
