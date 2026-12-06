import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileText, Info, ArrowLeft, Play, ShieldAlert } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { Banner } from '../components/C-banner';

export const NewCaseScreen: React.FC = () => {
  const [format, setFormat] = useState<'WFDB' | 'CSV'>('WFDB');
  const [samplingRate, setSamplingRate] = useState<number>(500);
  const [reportText, setReportText] = useState<string>('');
  const [ecgFiles, setEcgFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  const selectFormat = (next: 'WFDB' | 'CSV') => {
    setFormat(next);
    setEcgFiles([]);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ecgFiles.length === 0) {
      setError(
        format === 'WFDB'
          ? 'Fournissez le fichier .hea et le fichier .dat du même enregistrement.'
          : 'Fournissez un fichier .csv.',
      );
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const created = await api.createCase({
        ecgFiles,
        samplingRate: format === 'CSV' ? samplingRate : undefined,
        reportText,
      });
      navigate(`/cases/${created.caseRef}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Échec de création du cas. Réessayer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/cases')}
          className="p-1.5 rounded-md hover:bg-slate-200 text-text-muted hover:text-text transition-colors"
          title="Retour aux cas"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-text">Nouvelle Analyse Médicale</h1>
          <p className="text-sm text-text-muted mt-0.5">
            Téléversement de signal ECG 12 dérivations et rapport associé.
          </p>
        </div>
      </div>

      <Banner variant="info">
        <div className="text-xs">
          <strong>Pseudonymisation garantie :</strong> Tous les identifiants personnels (noms, dates de naissance)
          sont supprimés ou remplacés par un identifiant de cas pseudonymisé avant entrée dans le pipeline d'agents.
        </div>
      </Banner>

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-surface rounded-lg border border-border shadow-1 p-6 space-y-6">
        {/* Format Selector */}
        <div>
          <label className="block text-xs font-semibold text-text mb-2">
            Format des données ECG <span className="text-danger">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => selectFormat('WFDB')}
              className={`p-3 rounded-md border text-left transition-all ${
                format === 'WFDB'
                  ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary'
                  : 'border-border hover:bg-background text-text-muted'
              }`}
            >
              <div className="font-semibold text-sm">WFDB Standard (.hea + .dat)</div>
              <div className="text-xs mt-0.5">Format officiel PhysioNet / PTB-XL (recommandé)</div>
            </button>

            <button
              type="button"
              onClick={() => selectFormat('CSV')}
              className={`p-3 rounded-md border text-left transition-all ${
                format === 'CSV'
                  ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary'
                  : 'border-border hover:bg-background text-text-muted'
              }`}
            >
              <div className="font-semibold text-sm">Fichier CSV (12 colonnes)</div>
              <div className="text-xs mt-0.5">I, II, III, aVR, aVL, aVF, V1 à V6</div>
            </button>
          </div>
        </div>

        {/* CSV Sampling Rate */}
        {format === 'CSV' && (
          <div>
            <label className="block text-xs font-semibold text-text mb-1">
              Fréquence d'échantillonnage (Hz) <span className="text-danger">*</span>
            </label>
            <input
              type="number"
              min={50}
              max={10000}
              value={samplingRate}
              onChange={(e) => setSamplingRate(Number(e.target.value))}
              className="w-full max-w-xs px-3 py-2 border border-border-strong rounded-md text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary"
              required
            />
            <p className="text-[11px] text-text-muted mt-1">Gamme acceptée : 50 à 10 000 Hz (PTB-XL = 500 Hz)</p>
          </div>
        )}

        {/* ECG Dropzone */}
        <div>
          <label className="block text-xs font-semibold text-text mb-1">
            Fichiers du signal ECG <span className="text-danger">*</span>
          </label>
          <input
            ref={inputRef}
            id="ecg-files"
            data-testid="ecg-files"
            type="file"
            multiple={format === 'WFDB'}
            accept={format === 'WFDB' ? '.hea,.dat' : '.csv'}
            className="sr-only"
            onChange={(e) => setEcgFiles(Array.from(e.target.files ?? []))}
          />
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
            }}
            className="border-2 border-dashed border-border-strong/60 rounded-lg p-6 text-center bg-background/50 hover:bg-background transition-colors cursor-pointer"
          >
            <UploadCloud className="w-8 h-8 text-primary mx-auto mb-2" />
            <p className="text-sm font-medium text-text">
              Déposez vos fichiers ici, ou cliquez pour parcourir
            </p>
            <p className="text-xs text-text-muted mt-1">
              {format === 'WFDB'
                ? 'Fournissez le fichier .hea et le fichier .dat du même enregistrement.'
                : 'Fichier .csv avec les 12 dérivations. Taille max : 20 Mo.'}
            </p>

            <div className="mt-4 flex flex-wrap gap-2 justify-center">
              {ecgFiles.map((file) => (
                <span
                  key={file.name}
                  className="px-2.5 py-1 bg-surface border border-border rounded font-mono text-xs text-text flex items-center gap-1.5 shadow-sm"
                >
                  <FileText className="w-3.5 h-3.5 text-primary" />
                  {file.name}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Medical Report */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="text-xs font-semibold text-text">
              Rapport médical associé (facultatif)
            </label>
            <span className="text-[11px] font-mono text-text-muted">
              {reportText.length} / 10 000 caractères
            </span>
          </div>
          <textarea
            rows={4}
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            placeholder="Observations cliniques, antécédents, symptômes déclarés..."
            className="w-full p-3 border border-border-strong rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            maxLength={10000}
          />
          <p className="text-[11px] text-text-muted mt-1">
            Le rapport sera utilisé par l'agent de validation (règle R3) pour contrôler la cohérence avec la prédiction.
          </p>
        </div>

        {error && (
          <div role="alert">
            <Banner variant="danger">{error}</Banner>
          </div>
        )}

        {/* Action Buttons */}
        <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate('/cases')}
            className="px-4 py-2 border border-border rounded-md text-sm font-medium text-text-muted hover:text-text hover:bg-slate-100 transition-colors"
          >
            Annuler
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-5 py-2 bg-primary hover:bg-primary-hover text-white text-sm font-semibold rounded-md shadow-sm transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            {isSubmitting ? 'Lancement du pipeline...' : "Lancer l'analyse"}
          </button>
        </div>
      </form>
    </div>
  );
};
