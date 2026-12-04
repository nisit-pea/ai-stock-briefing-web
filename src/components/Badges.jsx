import { ChevronDown, ChevronUp, Minus } from 'lucide-react';
import { formatPercent, getSentimentMeta, toFiniteNumber } from '../lib/formatters';

export function SentimentBadge({ sentiment, compact = false }) {
  const meta = getSentimentMeta(sentiment);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${meta.bg} ${meta.text} ${meta.border}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function MarketBadge({ market }) {
  const label = String(market ?? 'N/A').trim() || 'N/A';
  const upper = label.toUpperCase();
  let tone =
    'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:border-[#334155]';
  if (upper === 'US') {
    tone =
      'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD] dark:bg-[#0284C7]/20 dark:text-[#38BDF8] dark:border-[#0284C7]/40';
  } else if (upper === 'SET') {
    tone =
      'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE] dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30';
  } else if (upper === 'MAI') {
    tone =
      'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE] dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-400/30';
  } else if (upper === 'HK') {
    tone =
      'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#F43F5E]/15 dark:text-[#FDA4AF] dark:border-[#F43F5E]/35';
  } else if (upper === 'TSE') {
    tone =
      'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30';
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wider ${tone}`}
    >
      {label}
    </span>
  );
}

export function DeltaPill({ valuePct, size = 'sm' }) {
  const num = toFiniteNumber(valuePct);
  if (num === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#64748B] tabular-nums dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#94A3B8]">
        <Minus className="h-3 w-3" />
        <span>—</span>
      </span>
    );
  }

  const isPositive = num > 0;
  const isNegative = num < 0;

  const classes = isPositive
    ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0] dark:bg-[#10B981]/15 dark:text-[#34D399] dark:border-[#10B981]/35'
    : isNegative
      ? 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3] dark:bg-[#F43F5E]/15 dark:text-[#FB7185] dark:border-[#F43F5E]/35'
      : 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:border-[#334155]';

  const sizeClass = size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]';

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border font-semibold tabular-nums ${classes} ${sizeClass}`}
    >
      {isPositive && <ChevronUp className="h-3.5 w-3.5 stroke-[2.5]" />}
      {isNegative && <ChevronDown className="h-3.5 w-3.5 stroke-[2.5]" />}
      {!isPositive && !isNegative && <Minus className="h-3 w-3" />}
      <span>{formatPercent(num)}</span>
    </span>
  );
}
