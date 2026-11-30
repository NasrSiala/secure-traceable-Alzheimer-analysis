import React from 'react';
import { Info, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';

interface BannerProps {
  variant: 'info' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const Banner: React.FC<BannerProps> = ({ variant, children, action, className = '' }) => {
  const styles = {
    info: 'bg-info-bg text-info border-info/30',
    success: 'bg-success-bg text-success border-success/30',
    warning: 'bg-warning-bg text-warning border-warning/30',
    danger: 'bg-danger-bg text-danger border-danger/30',
  };

  const icons = {
    info: <Info className="w-5 h-5 flex-shrink-0" />,
    success: <CheckCircle2 className="w-5 h-5 flex-shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 flex-shrink-0" />,
    danger: <XCircle className="w-5 h-5 flex-shrink-0" />,
  };

  return (
    <div
      role="alert"
      className={`flex items-center justify-between gap-3 px-4 py-3 rounded-md border text-sm font-medium ${styles[variant]} ${className}`}
    >
      <div className="flex items-center gap-3">
        {icons[variant]}
        <div>{children}</div>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
};
