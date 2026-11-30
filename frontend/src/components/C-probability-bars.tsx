import React from 'react';
import { ECGSuperclass } from '../types';

interface ProbabilityBarsProps {
  probabilities: Record<ECGSuperclass, number>;
  predictedClass: ECGSuperclass;
  threshold?: number;
}

const CLASS_DESCRIPTIONS: Record<ECGSuperclass, string> = {
  NORM: 'Rythme sinusal normal',
  MI: 'Infarctus du myocarde',
  STTC: 'Anomalies du segment ST / onde T',
  CD: 'Troubles de conduction cardiaque',
  HYP: 'Hypertrophie ventriculaire',
};

export const ProbabilityBars: React.FC<ProbabilityBarsProps> = ({
  probabilities,
  predictedClass,
  threshold = 0.7,
}) => {
  const classes: ECGSuperclass[] = ['NORM', 'MI', 'STTC', 'CD', 'HYP'];

  return (
    <div className="space-y-3.5">
      <div className="flex justify-between items-center text-xs text-text-muted mb-1">
        <span>Classes PTB-XL (Superclasses)</span>
        <span>Seuil confiance ({Math.round(threshold * 100)} %)</span>
      </div>

      <div className="space-y-3 relative">
        {/* Dotted threshold line */}
        <div
          className="absolute top-0 bottom-0 border-r-2 border-dashed border-border-strong/60 pointer-events-none z-10"
          style={{ left: `${threshold * 100}%` }}
          title={`Seuil minimal : ${Math.round(threshold * 100)}%`}
        />

        {classes.map((cls) => {
          const prob = probabilities[cls] || 0;
          const percent = Math.round(prob * 100);
          const isTop = cls === predictedClass;

          return (
            <div key={cls} className="space-y-1">
              <div className="flex justify-between items-center text-xs">
                <span
                  className={`font-semibold cursor-help ${
                    isTop ? 'text-primary' : 'text-text'
                  }`}
                  title={`${cls} — ${CLASS_DESCRIPTIONS[cls]}`}
                >
                  {cls} <span className="font-normal text-text-muted text-[11px]">({CLASS_DESCRIPTIONS[cls]})</span>
                </span>
                <span className={`font-mono font-medium ${isTop ? 'text-primary font-bold' : 'text-text-muted'}`}>
                  {percent} %
                </span>
              </div>

              <div className="h-2.5 w-full bg-background rounded-full overflow-hidden border border-border">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isTop ? 'bg-primary' : 'bg-slate-400'
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
