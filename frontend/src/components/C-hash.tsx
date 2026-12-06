import React, { useState } from 'react';
import { Copy, Check, Link } from 'lucide-react';

interface HashProps {
  value: string;
  type?: 'hash' | 'tx' | 'case_ref';
  truncate?: boolean;
  className?: string;
  showIcon?: boolean;
}

export const HashDisplay: React.FC<HashProps> = ({
  value,
  type = 'hash',
  truncate = true,
  className = '',
  showIcon = false,
}) => {
  const [copied, setCopied] = useState(false);

  if (!value) return <span className="text-text-muted">—</span>;

  const displayValue = truncate && value.length > 14
    ? `${value.substring(0, 8)}…${value.substring(value.length - 4)}`
    : value;

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isTx = type === 'tx';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs px-2 py-0.5 rounded border ${
        isTx
          ? 'bg-accent-bg/40 text-accent border-accent/20'
          : 'bg-background text-text-muted border-border'
      } ${className}`}
      title={value}
    >
      {showIcon && isTx && <Link className="w-3 h-3 text-accent" />}
      <span className="select-all">{displayValue}</span>
      <button
        onClick={handleCopy}
        aria-label="Copier la valeur complète"
        className="text-text-muted hover:text-primary transition-colors p-0.5 rounded"
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-success" />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
      </button>
      {copied && (
        <span className="text-[10px] font-sans font-medium text-success ml-0.5 animate-fade-in">
          Copié !
        </span>
      )}
    </span>
  );
};
