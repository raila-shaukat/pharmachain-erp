import React from 'react';
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';

interface StatusAlertProps {
  variant: 'error' | 'warning' | 'success';
  title?: string;
  message: string;
  onRetry?: () => void;
}

const VARIANT_STYLES: Record<StatusAlertProps['variant'], string> = {
  error: 'border-red-200 bg-red-50 text-red-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
};

export const StatusAlert: React.FC<StatusAlertProps> = ({
  variant,
  title,
  message,
  onRetry,
}) => {
  const Icon = variant === 'success' ? CheckCircle2 : AlertCircle;

  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm ${VARIANT_STYLES[variant]}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          {title && <p className="font-semibold">{title}</p>}
          <p className={title ? 'mt-0.5 text-xs opacity-90' : ''}>{message}</p>
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-current/25 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
};
