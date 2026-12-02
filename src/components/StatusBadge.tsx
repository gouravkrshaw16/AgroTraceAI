import { CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import type { ComplianceColorStatus } from '../lib/compliance';

interface StatusBadgeProps {
  status: ComplianceColorStatus | 'PASS' | 'FAIL' | 'PENDING' | 'ELIGIBLE' | 'WAITING' | 'PHI_UNAVAILABLE';
  label?: string;
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  if (status === 'GREEN' || status === 'PASS' || status === 'ELIGIBLE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        <span>{label || (status === 'ELIGIBLE' ? 'Eligible to Harvest' : 'Verified / Pass')}</span>
      </span>
    );
  }

  if (status === 'RED' || status === 'FAIL') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
        <span>{label || 'Non-compliant'}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
      <span>{label || (status === 'WAITING' ? 'PHI Waiting' : 'Pending Verification')}</span>
    </span>
  );
}
