/**
 * Formatting, sentiment classification, and safe data normalization helpers.
 * Uses Optional Chaining (?.) and Nullish Coalescing (??) throughout to prevent runtime crashes.
 */

export const MARKET_FILTERS = ['ALL', 'US', 'SET', 'mai', 'HK', 'TSE'];

export function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function formatNumber(value, decimals = 2) {
  const num = toFiniteNumber(value);
  if (num === null) return '—';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatCompactNumber(value) {
  const num = toFiniteNumber(value);
  if (num === null) return '—';
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatPrice(value, currency) {
  const num = toFiniteNumber(value);
  if (num === null) return '—';
  const cur = (currency ?? '').trim().toUpperCase();
  const decimals = cur === 'JPY' ? 0 : 2;
  const formatted = formatNumber(num, decimals);
  if (!cur) return formatted;
  const prefixMap = {
    USD: '$',
    THB: '฿',
    HKD: 'HK$',
    JPY: '¥',
    EUR: '€',
    GBP: '£',
  };
  const prefix = prefixMap[cur];
  return prefix ? `${prefix}${formatted}` : `${formatted} ${cur}`;
}

export function formatPercent(value, showSign = true) {
  const num = toFiniteNumber(value);
  if (num === null) return '—';
  const sign = showSign && num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2)}%`;
}

export function formatDateTimeTH(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatDateTH(dateString) {
  if (!dateString) return '—';
  // Parse YYYY-MM-DD safely without timezone shift
  const parts = String(dateString).split('-');
  let date;
  if (parts.length === 3 && parts[0].length === 4) {
    date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  } else {
    date = new Date(dateString);
  }
  if (Number.isNaN(date.getTime())) return String(dateString);
  return new Intl.DateTimeFormat('th-TH', {
    year: '2-digit',
    month: 'short',
    day: '2-digit',
  }).format(date);
}

export function formatShortChartDate(dateString) {
  if (!dateString) return '';
  const parts = String(dateString).split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
      }).format(date);
    }
  }
  return String(dateString);
}

/**
 * Normalizes sentiment values from DB:
 * Supports both ('positive' | 'negative' | 'neutral') and ('bullish' | 'bearish' | 'neutral').
 */
export function getSentimentMeta(rawSentiment) {
  const normalized = String(rawSentiment ?? '').trim().toLowerCase();

  if (normalized === 'positive' || normalized === 'bullish') {
    return {
      key: 'positive',
      label: normalized === 'bullish' ? 'เชิงบวก (Bullish)' : 'เชิงบวก',
      shortLabel: 'บวก',
      bg: 'bg-[#ECFDF5] dark:bg-[#10B981]/15',
      text: 'text-[#047857] dark:text-[#34D399]',
      border: 'border-[#A7F3D0] dark:border-[#10B981]/35',
      dot: 'bg-[#10B981]',
    };
  }

  if (normalized === 'negative' || normalized === 'bearish') {
    return {
      key: 'negative',
      label: normalized === 'bearish' ? 'เชิงลบ (Bearish)' : 'เชิงลบ',
      shortLabel: 'ลบ',
      bg: 'bg-[#FFF1F2] dark:bg-[#F43F5E]/15',
      text: 'text-[#BE123C] dark:text-[#FB7185]',
      border: 'border-[#FECDD3] dark:border-[#F43F5E]/35',
      dot: 'bg-[#F43F5E]',
    };
  }

  if (normalized === 'neutral') {
    return {
      key: 'neutral',
      label: 'เป็นกลาง',
      shortLabel: 'กลาง',
      bg: 'bg-[#F1F5F9] dark:bg-[#1E293B]',
      text: 'text-[#475569] dark:text-[#CBD5E1]',
      border: 'border-[#E2E8F0] dark:border-[#334155]',
      dot: 'bg-[#64748B] dark:bg-[#94A3B8]',
    };
  }

  return {
    key: 'none',
    label: 'ไม่ระบุ',
    shortLabel: '—',
    bg: 'bg-[#F1F5F9] dark:bg-[#1E293B]',
    text: 'text-[#64748B] dark:text-[#94A3B8]',
    border: 'border-[#E2E8F0] dark:border-[#334155]',
    dot: 'bg-[#94A3B8] dark:bg-[#64748B]',
  };
}

/**
 * Safely normalizes key_developments_json into an array of non-empty strings.
 */
export function normalizeKeyDevelopments(raw) {
  if (!raw) return [];
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return raw.trim() ? [raw.trim()] : [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        return String(item?.summary ?? item?.title ?? item?.text ?? '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

/**
 * Safely normalizes references_json into an array of { title, url, source }.
 */
export function normalizeReferences(raw) {
  if (!raw) return [];
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((item) => {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        const isUrl = /^https?:\/\//i.test(trimmed);
        return { title: trimmed, url: isUrl ? trimmed : null, source: null };
      }
      if (item && typeof item === 'object') {
        const url = item?.url ?? item?.link ?? null;
        const title = item?.title ?? item?.headline ?? item?.source ?? url ?? null;
        const source = item?.source ?? item?.publisher ?? null;
        if (!title) return null;
        return { title: String(title), url: url ? String(url) : null, source: source ? String(source) : null };
      }
      return null;
    })
    .filter(Boolean);
}

/**
 * Determines whether a briefing has material news according to the strict project rule:
 * "ไม่มีข่าวสำคัญ" if:
 *  - no briefing row exists, OR
 *  - headline_th === 'ไม่มีข่าวสำคัญ', OR
 *  - key_developments_json is empty ([]).
 */
export function hasMaterialNews(briefing) {
  if (!briefing) return false;
  const headline = String(briefing?.headline_th ?? '').trim();
  if (headline === 'ไม่มีข่าวสำคัญ') return false;
  const developments = normalizeKeyDevelopments(briefing?.key_developments_json);
  if (developments.length === 0) return false;
  return true;
}

/**
 * Identifies whether a watchlist row represents the SET Index benchmark.
 */
export function isSetIndexTicker(ticker) {
  const symbol = String(ticker?.symbol ?? '').trim().toUpperCase();
  const priceSymbol = String(ticker?.price_symbol ?? '').trim().toUpperCase();
  const name = String(ticker?.company_name ?? '').trim().toUpperCase();
  return (
    symbol === '^SET' ||
    symbol === '^SET.BK' ||
    symbol === 'SET' ||
    symbol === 'SET.BK' ||
    symbol === 'SETINDEX' ||
    symbol === 'SET INDEX' ||
    priceSymbol === '^SET.BK' ||
    priceSymbol === '^SET' ||
    name === 'SET INDEX'
  );
}

export function getPipelineStatusMeta(status) {
  const normalized = String(status ?? '').trim().toLowerCase();
  if (normalized === 'success' || normalized === 'completed' || normalized === 'ok') {
    return {
      label: 'สำเร็จ',
      bg: 'bg-[#ECFDF5] dark:bg-[#10B981]/15',
      text: 'text-[#047857] dark:text-[#34D399]',
      border: 'border-[#A7F3D0] dark:border-[#10B981]/35',
      dot: 'bg-[#10B981]',
    };
  }
  if (normalized === 'failed' || normalized === 'error') {
    return {
      label: 'ล้มเหลว',
      bg: 'bg-[#FFF1F2] dark:bg-[#F43F5E]/15',
      text: 'text-[#BE123C] dark:text-[#FB7185]',
      border: 'border-[#FECDD3] dark:border-[#F43F5E]/35',
      dot: 'bg-[#F43F5E]',
    };
  }
  if (normalized === 'running' || normalized === 'in_progress' || normalized === 'started') {
    return {
      label: 'กำลังทำงาน',
      bg: 'bg-[#E0F2FE] dark:bg-[#0284C7]/20',
      text: 'text-[#0369A1] dark:text-[#38BDF8]',
      border: 'border-[#BAE6FD] dark:border-[#0284C7]/40',
      dot: 'bg-[#0284C7] dark:bg-[#38BDF8]',
    };
  }
  return {
    label: status ? String(status) : 'ไม่ทราบสถานะ',
    bg: 'bg-[#F1F5F9] dark:bg-[#0F172A]',
    text: 'text-[#475569] dark:text-[#CBD5E1]',
    border: 'border-[#E2E8F0] dark:border-[#334155]',
    dot: 'bg-[#64748B] dark:bg-[#94A3B8]',
  };
}
