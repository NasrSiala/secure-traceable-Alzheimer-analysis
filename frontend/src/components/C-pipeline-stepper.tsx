import React from 'react';
import { Check, Loader2, X, Circle, Link as LinkIcon } from 'lucide-react';
import { PipelineStep } from '../types';
import { HashDisplay } from './C-hash';

interface PipelineStepperProps {
  steps: PipelineStep[];
  currentStepIndex?: number;
}

export const PipelineStepper: React.FC<PipelineStepperProps> = ({ steps }) => {
  return (
    <div className="bg-surface p-4 rounded-lg border border-border shadow-1">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-text">Pipeline d'Orchestration Agentique (LangGraph)</h3>
          <p className="text-xs text-text-muted mt-0.5">
            Chaque étape produit un artefact chiffré hors chaîne, haché (SHA-256) et ancré sur Hyperledger Fabric.
          </p>
        </div>
        <span className="text-xs font-mono font-medium text-accent bg-accent-bg px-2.5 py-1 rounded-sm border border-accent/20">
          7 agents autonomes
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
        {steps.map((step, idx) => {
          const isAnchored = step.status === 'ancre';
          const isRunning = step.status === 'en_cours';
          const isFailed = step.status === 'echec';
          const isPending = step.status === 'a_venir' || step.status === 'non_executee';

          return (
            <div
              key={step.id || idx}
              className={`relative flex flex-col justify-between p-2.5 rounded-md border text-xs transition-all ${
                isAnchored
                  ? 'bg-surface border-success/40 shadow-sm'
                  : isRunning
                  ? 'bg-info-bg/30 border-primary shadow-sm'
                  : isFailed
                  ? 'bg-danger-bg/40 border-danger'
                  : 'bg-background/60 border-border text-text-muted opacity-80'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="font-mono text-[10px] text-text-muted">
                  0{idx + 1}
                </span>

                <div className="w-5 h-5 rounded-full flex items-center justify-center">
                  {isAnchored && (
                    <div className="w-5 h-5 rounded-full bg-success text-white flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                  {isRunning && (
                    <Loader2 className="w-4 h-4 text-primary animate-spin" />
                  )}
                  {isFailed && (
                    <div className="w-5 h-5 rounded-full bg-danger text-white flex items-center justify-center">
                      <X className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                  {isPending && (
                    <Circle className="w-3.5 h-3.5 text-text-disabled" />
                  )}
                </div>
              </div>

              <div>
                <div className="font-semibold text-text truncate" title={step.name}>
                  {step.name}
                </div>
                <div className="text-[10px] text-text-muted font-mono truncate" title={step.agent}>
                  {step.agent}
                </div>
              </div>

              {step.durationMs !== undefined && (
                <div className="text-[10px] text-text-muted mt-1 font-mono">
                  {step.durationMs} ms
                </div>
              )}

              {step.txId && (
                <div className="mt-2 pt-1.5 border-t border-border flex items-center gap-1 text-[10px] text-accent font-mono truncate">
                  <LinkIcon className="w-2.5 h-2.5 flex-shrink-0" />
                  <span className="truncate">{step.txId.substring(0, 10)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
