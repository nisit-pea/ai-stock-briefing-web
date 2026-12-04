import { formatDateTimeTH, formatNumber, toFiniteNumber } from '../lib/formatters';

const GLOBAL_INDEX_ITEMS = [
  {
    key: 'SET',
    defaultLabel: 'SET',
    defaultRegion: 'TH',
    filterTarget: 'SET',
    activeMarkets: ['SET', 'MAI', 'TH'],
  },
  {
    key: 'TSE',
    defaultLabel: 'TSE',
    defaultRegion: 'JP',
    filterTarget: 'TSE',
    activeMarkets: ['TSE', 'JP'],
  },
  {
    key: 'HSI',
    defaultLabel: 'HSI',
    defaultRegion: 'HK',
    filterTarget: 'HK',
    activeMarkets: ['HK'],
  },
  {
    key: 'CSI300',
    defaultLabel: 'CSI 300',
    defaultRegion: 'CN',
    filterTarget: 'HK',
    activeMarkets: ['HK', 'CN'],
  },
  {
    key: 'SP500',
    defaultLabel: 'S&P 500',
    defaultRegion: 'US',
    filterTarget: 'US',
    activeMarkets: ['US'],
  },
  {
    key: 'NASDAQ',
    defaultLabel: 'Nasdaq',
    defaultRegion: 'US',
    filterTarget: 'US',
    activeMarkets: ['US'],
  },
  {
    key: 'NYSE',
    defaultLabel: 'NYSE',
    defaultRegion: 'US',
    filterTarget: 'US',
    activeMarkets: ['US'],
  },
];

function formatSignedPoints(change) {
  const num = toFiniteNumber(change);
  if (num === null) return null;
  const sign = num > 0 ? '+' : '';
  return `${sign}${formatNumber(num, 2)}`;
}

function formatIndexDeltaPct(changePct) {
  const num = toFiniteNumber(changePct);
  if (num === null) return null;
  const arrow = num >= 0 ? '▲' : '▼';
  const sign = num > 0 ? '+' : '';
  return `${arrow} ${sign}${num.toFixed(2)}%`;
}

export function GlobalMarketIndexStrip({
  marketIndices,
  selectedMarketFilter = 'ALL',
  onSelectMarketFilter,
}) {
  const safeIndices =
    marketIndices && typeof marketIndices === 'object' && !Array.isArray(marketIndices)
      ? marketIndices
      : {};
  const normalizedFilter = String(selectedMarketFilter ?? 'ALL')
    .trim()
    .toUpperCase();
  const isInteractive = typeof onSelectMarketFilter === 'function';

  const handleCardClick = (spec, isActive) => {
    if (!isInteractive) return;
    onSelectMarketFilter(isActive ? 'ALL' : spec.filterTarget);
  };

  return (
    <section aria-label="แถบดัชนีตลาดโลก 7 ตลาด" className="w-full">
      <div className="flex gap-2.5 overflow-x-auto pb-1 lg:grid lg:grid-cols-7 lg:gap-2.5 lg:overflow-visible lg:pb-0">
        {GLOBAL_INDEX_ITEMS.map((spec) => {
          const entry = safeIndices?.[spec.key] ?? null;
          const label = String(entry?.label ?? spec.defaultLabel);
          const region = String(entry?.region ?? spec.defaultRegion);
          const value = toFiniteNumber(entry?.value);
          const change = toFiniteNumber(entry?.change);
          const changePct = toFiniteNumber(entry?.change_pct);
          const updatedAt = entry?.updated_at ?? null;

          const isActive =
            normalizedFilter !== 'ALL' && spec.activeMarkets.includes(normalizedFilter);

          const formattedValue = value !== null ? formatNumber(value, 2) : '—';
          const formattedDeltaPct = formatIndexDeltaPct(changePct);
          const formattedPoints = formatSignedPoints(change);
          const formattedUpdatedAt = updatedAt ? formatDateTimeTH(updatedAt) : null;

          const tooltipParts = [`${label} (${region})`];
          if (formattedPoints !== null) {
            tooltipParts.push(`เปลี่ยนแปลง ${formattedPoints} จุด`);
          }
          if (formattedUpdatedAt && formattedUpdatedAt !== '—') {
            tooltipParts.push(`อัปเดตล่าสุด ${formattedUpdatedAt}`);
          } else if (value === null) {
            tooltipParts.push('ยังไม่มีข้อมูลดัชนีในระบบ');
          }
          const tooltipText = tooltipParts.join(' • ');

          const deltaColorClass =
            changePct === null
              ? 'text-[#94A3B8] dark:text-[#64748B]'
              : changePct >= 0
                ? 'text-[#10B981]'
                : 'text-[#F43F5E]';

          return (
            <button
              key={spec.key}
              type="button"
              onClick={() => handleCardClick(spec, isActive)}
              disabled={!isInteractive}
              aria-pressed={isActive}
              aria-label={`ดัชนี ${label} (${region}) ${
                isActive ? 'กำลังกรองตลาดนี้ คลิกเพื่อแสดงทุกตลาด' : 'คลิกเพื่อกรองหุ้นในตลาดนี้'
              }`}
              title={tooltipText}
              className={`min-w-[138px] shrink-0 rounded-lg border px-3 py-2.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-1 dark:focus:ring-offset-[#0B1120] lg:min-w-0 ${
                isInteractive ? 'cursor-pointer' : 'cursor-default'
              } ${
                isActive
                  ? 'border-[#0284C7] bg-[#F0F9FF]/50 ring-1 ring-[#0284C7]/25 shadow-[0_1px_2px_0_rgba(2,132,199,0.08)] dark:border-[#38BDF8] dark:bg-[#0284C7]/15 dark:ring-[#38BDF8]/30'
                  : 'border-[#E2E8F0] bg-white shadow-[0_1px_2px_0_rgba(15,23,42,0.04),0_1px_3px_0_rgba(15,23,42,0.02)] hover:border-[#CBD5E1] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#111827] dark:shadow-none dark:hover:border-[#475569] dark:hover:bg-[#1E293B]'
              }`}
            >
              {/* Line 1: Index Short Name + Region Badge */}
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`truncate text-[11px] font-semibold tracking-[0.02em] ${
                    isActive
                      ? 'text-[#0284C7] dark:text-[#38BDF8]'
                      : 'text-[#475569] dark:text-[#94A3B8]'
                  }`}
                >
                  {label}
                </span>
                <span
                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-[0.04em] ${
                    isActive
                      ? 'border-[#BAE6FD] bg-[#E0F2FE] text-[#0369A1] dark:border-[#0284C7]/40 dark:bg-[#0284C7]/25 dark:text-[#38BDF8]'
                      : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#94A3B8]'
                  }`}
                >
                  {region}
                </span>
              </div>

              {/* Line 2: Primary Index Value */}
              <div
                className={`font-display mt-1 truncate text-[15px] font-semibold leading-5 tracking-tight tabular-nums ${
                  value !== null
                    ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                    : 'text-[#94A3B8] dark:text-[#64748B]'
                }`}
              >
                {formattedValue}
              </div>

              {/* Line 3: Percentage Change */}
              <div
                className={`mt-1 truncate text-[11px] font-semibold leading-4 tabular-nums ${deltaColorClass}`}
              >
                {formattedDeltaPct ?? '—'}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default GlobalMarketIndexStrip;
