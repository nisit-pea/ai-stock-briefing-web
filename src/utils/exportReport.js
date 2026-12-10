import * as XLSX from 'xlsx';

const EXCEL_FORBIDDEN_CHARS = /[\\/?*[\]:]/g;
const MAX_EXCEL_SHEET_NAME_LEN = 31;

export function getBangkokDateString(dateObj = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dateObj);
  } catch {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function getBangkokDateTimeString(dateObj = new Date()) {
  try {
    return new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dateObj);
  } catch {
    return dateObj.toLocaleString();
  }
}

export function sanitizeExcelSheetName(rawName, usedNames = new Set()) {
  const cleaned = String(rawName ?? '')
    .replace(EXCEL_FORBIDDEN_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = (cleaned || 'Sheet').slice(0, MAX_EXCEL_SHEET_NAME_LEN);

  if (!usedNames.has(base.toLowerCase())) {
    usedNames.add(base.toLowerCase());
    return base;
  }

  for (let i = 2; i < 100; i += 1) {
    const suffix = `_${i}`;
    const candidate = `${base.slice(0, MAX_EXCEL_SHEET_NAME_LEN - suffix.length)}${suffix}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
  }

  const fallback = `Sheet_${Date.now().toString().slice(-4)}`;
  usedNames.add(fallback.toLowerCase());
  return fallback;
}

function estimateDisplayWidth(val) {
  if (val === null || val === undefined) return 0;
  const str = String(val);
  let width = 0;
  for (const ch of str) {
    // Slightly widen wide/CJK characters; Thai combining marks take less visual width
    const code = ch.charCodeAt(0);
    if (code >= 0x0e31 && code <= 0x0e4e && code !== 0x0e32 && code !== 0x0e33) {
      width += 0.35;
    } else if (code > 0x2e80) {
      width += 1.8;
    } else {
      width += 1;
    }
  }
  return Math.ceil(width);
}

function computeAutoColWidths(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const headers = [];
  const headerSet = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    for (const key of Object.keys(row)) {
      if (!headerSet.has(key)) {
        headerSet.add(key);
        headers.push(key);
      }
    }
  }

  return headers.map((header) => {
    let maxLen = estimateDisplayWidth(header);
    for (const row of rows) {
      const cellLen = estimateDisplayWidth(row?.[header]);
      if (cellLen > maxLen) maxLen = cellLen;
    }
    const clamped = Math.min(48, Math.max(10, maxLen + 3));
    return { wch: clamped };
  });
}

function normalizeFilenameBase(filename, extension) {
  const raw = String(filename ?? 'report')
    .trim()
    .replace(new RegExp(`\\.${extension}$`, 'i'), '')
    .replace(/[\\/?*[\]:<>|"]/g, '_');
  const base = raw || 'report';
  const dateTag = getBangkokDateString();
  return `${base}_${dateTag}.${extension}`;
}

export function exportToExcel(sheets = [], filename = 'wealth_report') {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set();

  const sheetList =
    Array.isArray(sheets) && sheets.length > 0
      ? sheets
      : [{ sheetName: 'Report', rows: [{ 'สถานะ': 'ไม่มีข้อมูล' }] }];

  for (const sheet of sheetList) {
    const safeName = sanitizeExcelSheetName(sheet?.sheetName ?? 'Sheet', usedNames);
    const rawRows = Array.isArray(sheet?.rows) ? sheet.rows : [];
    const safeRows = rawRows.length > 0 ? rawRows : [{ 'สถานะ': 'ไม่มีข้อมูล' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    ws['!cols'] = computeAutoColWidths(safeRows);
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  }

  const finalFilename = normalizeFilenameBase(filename, 'xlsx');
  XLSX.writeFile(wb, finalFilename);
  return { ok: true, filename: finalFilename };
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function extractOrderedHeaders(rows) {
  const headers = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }
  return headers;
}

export function exportToCsv(rows = [], filename = 'wealth_report') {
  const safeRows =
    Array.isArray(rows) && rows.length > 0 ? rows : [{ 'สถานะ': 'ไม่มีข้อมูล' }];
  const headers = extractOrderedHeaders(safeRows);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...safeRows.map((row) => headers.map((h) => escapeCsvCell(row?.[h])).join(',')),
  ];

  // UTF-8 BOM ensures Thai text opens cleanly in Microsoft Excel
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const finalFilename = normalizeFilenameBase(filename, 'csv');

  const link = document.createElement('a');
  link.href = url;
  link.download = finalFilename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { ok: true, filename: finalFilename };
}

function sanitizeTsvCell(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\r\n|\r|\n/g, ' ').replace(/\t/g, ' ');
}

async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    document.body.removeChild(textarea);
    return copied;
  }

  return false;
}

export async function exportToGoogleSheets(rows = []) {
  const safeRows =
    Array.isArray(rows) && rows.length > 0 ? rows : [{ 'สถานะ': 'ไม่มีข้อมูล' }];
  const headers = extractOrderedHeaders(safeRows);
  const tsvLines = [
    headers.map(sanitizeTsvCell).join('\t'),
    ...safeRows.map((row) => headers.map((h) => sanitizeTsvCell(row?.[h])).join('\t')),
  ];
  const tsvText = tsvLines.join('\n');

  const copied = await copyTextToClipboard(tsvText);

  if (typeof window !== 'undefined') {
    window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
  }

  return {
    ok: true,
    copied,
    message: copied
      ? 'คัดลอกข้อมูลลง Clipboard แล้ว — เมื่อหน้า Google Sheets เปิดขึ้น ให้กด Ctrl+V เพื่อวางทันที (หากต้องการหลายชีตแนะนำ Export เป็น .xlsx แล้วนำเข้า)'
      : 'เปิดหน้า Google Sheets แล้ว แต่เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ (แนะนำ Export เป็น .xlsx หรือ .csv แล้วนำเข้า)',
  };
}
