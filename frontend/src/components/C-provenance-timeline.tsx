import React from 'react';
import { ArrowDown, Link as LinkIcon, ShieldCheck, Cpu, Database, CheckCircle2 } from 'lucide-react';
import { ArtifactRecord } from '../types';
import { HashDisplay } from './C-hash';

interface ProvenanceTimelineProps {
  artifacts: ArtifactRecord[];
}

const TYPE_LABELS: Record<string, { title: string; desc: string; icon: React.ReactNode }> = {
  original: {
    title: 'Donnée Originale',
    desc: 'Fichier ECG brut (.hea/.dat ou .csv) et rapport médical pseudonymisés.',
    icon: <Database className="w-4 h-4 text-primary" />,
  },
  processed: {
    title: 'Donnée Traitée',
    desc: 'Signal nettoyé, filtrage FIR 40 Hz bit-exact et décimation x5.',
    icon: <Cpu className="w-4 h-4 text-primary" />,
  },
  features: {
    title: 'Caractéristiques Extraites',
    desc: 'Représentation vectorielle temporelle et spectrale des 12 dérivations.',
    icon: <Database className="w-4 h-4 text-primary" />,
  },
  prediction: {
    title: 'Prédiction IA',
    desc: 'Probabilités par classe du modèle CNN-1D et validation de son empreinte.',
    icon: <Cpu className="w-4 h-4 text-primary" />,
  },
  validation: {
    title: 'Validation des Règles',
    desc: 'Vérification R1 à R5 (confiance, qualité, cohérence sémantique, intégrité).',
    icon: <ShieldCheck className="w-4 h-4 text-primary" />,
  },
  explanation: {
    title: 'Explication Clinique',
    desc: 'Synthèse textuelle formulée en langage clair sans prétention diagnostique.',
    icon: <CheckCircle2 className="w-4 h-4 text-primary" />,
  },
  final_result: {
    title: 'Résultat Final',
    desc: 'Décision officielle du prototype scellée sur le registre.',
    icon: <LinkIcon className="w-4 h-4 text-accent" />,
  },
};

export const ProvenanceTimeline: React.FC<ProvenanceTimelineProps> = ({ artifacts }) => {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-text">Registre de Traçabilité Hyperledger Fabric</h3>
          <p className="text-xs text-text-muted mt-0.5">
            Chaque maillon référence son artefact parent cryptographique. Toute modification altère la chaîne.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs px-2.5 py-1 bg-accent-bg text-accent font-semibold rounded border border-accent/20 flex items-center gap-1.5">
            <LinkIcon className="w-3.5 h-3.5" />
            Canal medtrace · Org1 & Org2
          </span>
        </div>
      </div>

      <div className="relative pl-6 space-y-6 before:absolute before:left-3 before:top-3 before:bottom-3 before:w-0.5 before:bg-accent/30">
        {artifacts.map((art, index) => {
          const info = TYPE_LABELS[art.artifactType] || {
            title: art.artifactType,
            desc: '',
            icon: <LinkIcon className="w-4 h-4 text-accent" />,
          };

          return (
            <div key={art.artifactId} className="relative flex items-start gap-4 group">
              {/* Node bullet */}
              <div className="absolute -left-6 top-1.5 w-6 h-6 rounded-full bg-surface border-2 border-accent text-accent flex items-center justify-center shadow-sm">
                <span className="text-[10px] font-bold font-mono">{index + 1}</span>
              </div>

              {/* Card */}
              <div className="flex-1 bg-surface p-4 rounded-lg border border-border shadow-1 hover:border-accent/40 transition-colors">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    {info.icon}
                    <span className="font-semibold text-sm text-text">{info.title}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-background font-mono text-text-muted border border-border">
                      {art.artifactType}
                    </span>
                  </div>

                  <span className="text-xs font-mono text-text-muted">
                    {new Date(art.txTimestamp).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>

                <p className="text-xs text-text-muted mb-3">{info.desc}</p>

                {/* Cryptographic properties */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs bg-background p-2.5 rounded border border-border font-mono">
                  <div>
                    <span className="text-text-muted">Empreinte SHA-256 :</span>
                    <div className="mt-0.5">
                      <HashDisplay value={art.sha256} type="hash" />
                    </div>
                  </div>

                  <div>
                    <span className="text-accent flex items-center gap-1 font-semibold">
                      <LinkIcon className="w-3 h-3" /> Transaction Fabric :
                    </span>
                    <div className="mt-0.5">
                      <HashDisplay value={art.txId} type="tx" />
                    </div>
                  </div>

                  <div className="text-[11px] text-text-muted">
                    <span>Créateur : </span>
                    <span className="text-text font-medium">{art.creatorId}</span> ({art.creatorMspId})
                  </div>

                  <div className="text-[11px] text-text-muted">
                    <span>Parent : </span>
                    {art.parentArtifactId ? (
                      <span className="text-accent font-medium">{art.parentArtifactId}</span>
                    ) : (
                      <span className="text-text-muted">Racine (None)</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
