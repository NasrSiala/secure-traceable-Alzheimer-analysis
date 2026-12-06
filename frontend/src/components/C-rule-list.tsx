import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, MinusCircle } from 'lucide-react';
import { ValidationRule } from '../types';

interface RuleListProps {
  rules: ValidationRule[];
}

export const RuleList: React.FC<RuleListProps> = ({ rules }) => {
  return (
    <div className="divide-y divide-border border border-border rounded-md bg-surface">
      {rules.map((rule) => {
        let statusIcon = <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />;
        let statusClass = 'text-success';

        if (rule.status === 'echec') {
          statusIcon = <AlertTriangle className="w-4 h-4 text-warning flex-shrink-0" />;
          statusClass = 'text-warning font-semibold';
        } else if (rule.status === 'non_applicable') {
          statusIcon = <MinusCircle className="w-4 h-4 text-text-disabled flex-shrink-0" />;
          statusClass = 'text-text-disabled';
        }

        return (
          <div key={rule.ruleId} className="p-3 flex items-start justify-between gap-3 text-sm">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5">{statusIcon}</div>
              <div>
                <div className="font-medium text-text flex items-center gap-2">
                  <span className="font-mono text-xs px-1.5 py-0.5 bg-background rounded text-text-muted border border-border">
                    {rule.ruleId}
                  </span>
                  {rule.title}
                </div>
                <p className="text-xs text-text-muted mt-0.5">{rule.description}</p>
              </div>
            </div>

            <div className="text-right flex-shrink-0 font-mono text-xs">
              <div className={statusClass}>{rule.measuredValue}</div>
              <div className="text-[11px] text-text-muted">Seuil : {rule.threshold}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
