import { ChevronDown, ChevronUp, Minus } from 'lucide-react';
import { formatPercent, getSentimentMeta, toFiniteNumber } from '../lib/formatters';

export function SentimentBadge({ sentiment, compact = false }) {
  const meta = getSentimentMeta(sentiment);
  const key = meta?.key;

  const toneClass =
    key === 'positive'
      ? 'border-[var(--color-success)]/30 bg-[var(--color-success)]/12 text-[var(--color-success)]'
      : key === 'negative'
        ? 'border-[var(--color-critical)]/30 bg-[var(--color-critical)]/12 text-[var(--color-critical)]'
        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-muted)]';

  const dotClass =
    key === 'positive'
      ? 'bg-[var(--color-success)]'
      : key === 'negative'
        ? 'bg-[var(--color-critical)]'
        : 'bg-[var(--text-muted)]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${toneClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function MarketBadge({ market }) {
  const label = String(market ?? 'N/A').trim() || 'N/A';
  const upper = label.toUpperCase();
  let tone =
    'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]';

  if (upper === 'US') {
    tone =
      'border-[var(--brand-primary)]/30 bg-[var(--brand-tint)] text-[var(--brand-primary)]';
  } else if (upper === 'SET' || upper === 'MAI') {
    tone =
      'border-[var(--brand-primary-deep)]/30 bg-[var(--brand-tint)] text-[var(--brand-primary)]';
  } else if (upper === 'HK') {
    tone =
      'border-[var(--color-critical)]/30 bg-[var(--color-critical)]/10 text-[var(--color-critical)]';
  } else if (upper === 'TSE') {
    tone =
      'border-[var(--color-attention)]/35 bg-[var(--color-attention)]/12 text-[#9A6700] dark:text-[#F7B928]';
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wider ${tone}`}
    >
      {label}
    </span>
  );
}

export function DeltaPill({ valuePct, size = 'sm' }) {
  const num = toFiniteNumber(valuePct);
  if (num === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
        <Minus className="h-3 w-3" />
        <span>—</span>
      </span>
    );
  }

  const isPositive = num > 0;
  const isNegative = num < 0;

  const classes = isPositive
    ? 'border-[var(--color-success)]/30 bg-[var(--color-success)]/12 text-[var(--color-success)]'
    : isNegative
      ? 'border-[var(--color-critical)]/30 bg-[var(--color-critical)]/12 text-[var(--color-critical)]'
      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-soft)] text-[var(--text-secondary)]';

  const sizeClass = size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2.5 py-0.5 text-[11px]';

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
