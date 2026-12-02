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
  let tone = 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';
  if (upper === 'US') tone = 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]';
  else if (upper === 'SET') tone = 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]';
  else if (upper === 'MAI') tone = 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]';
  else if (upper === 'HK') tone = 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';
  else if (upper === 'TSE') tone = 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]';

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
      <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#64748B] tabular-nums">
        <Minus className="h-3 w-3" />
        <span>—</span>
      </span>
    );
  }

  const isPositive = num > 0;
  const isNegative = num < 0;

  const classes = isPositive
    ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
    : isNegative
      ? 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
      : 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';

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
