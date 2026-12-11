"""Fetch historical dividends & project upcoming 12-month XD/dividend calendar
from Yahoo Finance (`yfinance`) into Supabase `public.stock_dividend_calendar`.

Safety rules:
    - Never hardcode credentials; uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
    - Only processes held stocks (`watchlist_tickers.holding_amount > 0`).
    - NEVER deletes or overwrites rows where `status IN ('CONFIRMED', 'PAID')`
      or `source = 'MANUAL'`.
    - Skips generating an `ESTIMATED` row if a `CONFIRMED` / `PAID` / `MANUAL` row
      already exists within +/- 20 days of the projected `ex_date`.
    - Cleans up only auto-generated `ESTIMATED` (`source = 'YFINANCE'`) rows for
      sold-out tickers (`holding_amount = 0`) or stale estimates older than 30 days.

Usage:
    python scripts/fetch_dividend_calendar.py
"""

from __future__ import annotations

import math
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

import yfinance as yf
from supabase import Client, create_client

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass


TH_TZ = timezone(timedelta(hours=7))

HISTORY_LOOKBACK_DAYS = 456  # ~15 months
PROJECTION_HORIZON_DAYS = 365  # 12 months ahead
DEFAULT_PAY_DATE_OFFSET_DAYS = 18
PROTECTED_WINDOW_DAYS = 20
STALE_ESTIMATE_RETENTION_DAYS = 30
REQUEST_DELAY_SECONDS = 0.75
DELETE_BATCH_SIZE = 100

PROTECTED_STATUSES = {"CONFIRMED", "PAID"}
MANUAL_SOURCE = "MANUAL"
AUTO_SOURCE = "YFINANCE"
ESTIMATED_STATUS = "ESTIMATED"

WHT_PCT_BY_CURRENCY: Dict[str, float] = {
    "THB": 10.0,
    "USD": 15.0,
    "HKD": 0.0,
}
DEFAULT_WHT_PCT = 10.0


def to_finite_float(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num):
        return None
    return num


def parse_to_date(value: Any) -> Optional[date]:
    """Convert date / datetime / pandas.Timestamp / ISO string / list into `datetime.date`."""
    if value is None:
        return None
    if isinstance(value, (list, tuple)):
        return parse_to_date(value[0]) if value else None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if hasattr(value, "to_pydatetime"):
        try:
            return value.to_pydatetime().date()
        except Exception:
            pass
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        # Unix epoch seconds (e.g. from ticker.info['exDividendDate'])
        try:
            if value > 0:
                return datetime.fromtimestamp(float(value), tz=timezone.utc).date()
        except Exception:
            return None
    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            return None
        try:
            return date.fromisoformat(raw[:10])
        except ValueError:
            return None
    return None


def add_one_year(d: date) -> date:
    """Shift a date forward by exactly 1 calendar year, handling Feb 29 -> Feb 28."""
    try:
        return d.replace(year=d.year + 1)
    except ValueError:
        return d.replace(year=d.year + 1, day=28)


def resolve_wht_pct(currency: str) -> float:
    cur = (currency or "").strip().upper()
    return WHT_PCT_BY_CURRENCY.get(cur, DEFAULT_WHT_PCT)


def resolve_lookup_symbol(ticker: Dict[str, Any]) -> str:
    price_symbol = str(ticker.get("price_symbol") or "").strip()
    if price_symbol:
        return price_symbol
    return str(ticker.get("symbol") or "").strip()


def fetch_held_tickers(supabase: Client) -> List[Dict[str, Any]]:
    """Fetch watchlist tickers currently held in portfolio (`holding_amount > 0`)."""
    res = (
        supabase.table("watchlist_tickers")
        .select("id, symbol, price_symbol, currency, market, holding_amount")
        .gt("holding_amount", 0)
        .order("symbol")
        .execute()
    )
    rows = list(res.data or [])
    held: List[Dict[str, Any]] = []
    for row in rows:
        qty = to_finite_float(row.get("holding_amount"))
        sym = str(row.get("symbol") or "").strip().upper()
        if sym and qty is not None and qty > 0:
            held.append(row)
    return held


def extract_calendar_dates(tk: yf.Ticker) -> Tuple[Optional[date], Optional[date]]:
    """Extract upcoming Ex-Dividend Date and optional Dividend Date from `tk.calendar`."""
    ex_dt: Optional[date] = None
    pay_dt: Optional[date] = None

    try:
        cal = tk.calendar
    except Exception:
        cal = None

    if isinstance(cal, dict):
        ex_dt = parse_to_date(
            cal.get("Ex-Dividend Date") or cal.get("exDividendDate")
        )
        pay_dt = parse_to_date(
            cal.get("Dividend Date") or cal.get("dividendDate")
        )
    elif cal is not None and hasattr(cal, "empty") and not cal.empty:
        # Older yfinance DataFrame format
        try:
            if "Ex-Dividend Date" in cal.index:
                ex_dt = parse_to_date(cal.loc["Ex-Dividend Date"].iloc[0])
            elif "Ex-Dividend Date" in cal.columns:
                ex_dt = parse_to_date(cal["Ex-Dividend Date"].iloc[0])

            if "Dividend Date" in cal.index:
                pay_dt = parse_to_date(cal.loc["Dividend Date"].iloc[0])
            elif "Dividend Date" in cal.columns:
                pay_dt = parse_to_date(cal["Dividend Date"].iloc[0])
        except Exception:
            pass

    if pay_dt is not None and ex_dt is not None and pay_dt < ex_dt:
        pay_dt = None

    return ex_dt, pay_dt


def fetch_recent_dividends(
    tk: yf.Ticker, today_th: date
) -> Tuple[List[Tuple[date, float]], List[Tuple[date, float]]]:
    """Fetch dividend series over the last ~15 months (and any future dates in series).

    Returns:
        (historical_15m, future_in_series) sorted ascending by date.
    """
    cutoff_start = today_th - timedelta(days=HISTORY_LOOKBACK_DAYS)
    horizon_end = today_th + timedelta(days=PROJECTION_HORIZON_DAYS)

    div_series = tk.dividends
    if div_series is None or len(div_series) == 0:
        return [], []

    grouped_hist: Dict[date, float] = {}
    grouped_future: Dict[date, float] = {}

    for ts, raw_val in div_series.items():
        div_date = parse_to_date(ts)
        amount = to_finite_float(raw_val)
        if div_date is None or amount is None or amount <= 0:
            continue

        if cutoff_start <= div_date <= today_th:
            grouped_hist[div_date] = round(grouped_hist.get(div_date, 0.0) + amount, 6)
        elif today_th < div_date <= horizon_end:
            grouped_future[div_date] = round(
                grouped_future.get(div_date, 0.0) + amount, 6
            )

    return sorted(grouped_hist.items()), sorted(grouped_future.items())


def estimate_dps_for_calendar_date(
    target_ex_date: date,
    historical_15m: List[Tuple[date, float]],
    tk: yf.Ticker,
) -> Optional[float]:
    """Pick the best DPS estimate for an upcoming `ticker.calendar` Ex-Dividend Date."""
    if historical_15m:
        # Prefer matching seasonal cycle (~1 year prior within +/- 45 days)
        prev_year_approx = target_ex_date - timedelta(days=365)
        best_match: Optional[Tuple[int, float]] = None
        for hist_date, hist_dps in historical_15m:
            diff_days = abs((hist_date - prev_year_approx).days)
            if diff_days <= 45:
                if best_match is None or diff_days < best_match[0]:
                    best_match = (diff_days, hist_dps)
        if best_match is not None and best_match[1] > 0:
            return round(best_match[1], 6)

        # Fallback: latest historical dividend payment
        latest_dps = historical_15m[-1][1]
        if latest_dps > 0:
            return round(latest_dps, 6)

    # Secondary fallback: ticker.info['lastDividendValue']
    try:
        raw_info = tk.info
        if isinstance(raw_info, dict):
            last_div = to_finite_float(raw_info.get("lastDividendValue"))
            if last_div is not None and last_div > 0:
                return round(last_div, 6)
    except Exception:
        pass

    return None


def build_upcoming_candidates(
    lookup_symbol: str, today_th: date
) -> List[Dict[str, Any]]:
    """Build deduplicated upcoming 12-month dividend estimates for one ticker."""
    horizon_end = today_th + timedelta(days=PROJECTION_HORIZON_DAYS)
    tk = yf.Ticker(lookup_symbol)

    historical_15m, future_in_series = fetch_recent_dividends(tk, today_th)
    calendar_ex_date, calendar_pay_date = extract_calendar_dates(tk)

    candidates: List[Dict[str, Any]] = []

    def has_candidate_within(target_date: date, window_days: int) -> bool:
        return any(
            abs((item["ex_date"] - target_date).days) <= window_days
            for item in candidates
        )

    # 1) Prioritize confirmed/scheduled future Ex-Dividend Date from `ticker.calendar`
    if (
        calendar_ex_date is not None
        and today_th <= calendar_ex_date <= horizon_end
    ):
        # If Yahoo series already has an exact future DPS near calendar_ex_date, use it
        dps_val: Optional[float] = None
        for f_date, f_dps in future_in_series:
            if abs((f_date - calendar_ex_date).days) <= 7:
                dps_val = f_dps
                break
        if dps_val is None:
            dps_val = estimate_dps_for_calendar_date(
                calendar_ex_date, historical_15m, tk
            )

        if dps_val is not None and dps_val > 0:
            pay_date = (
                calendar_pay_date
                if calendar_pay_date is not None
                else calendar_ex_date + timedelta(days=DEFAULT_PAY_DATE_OFFSET_DAYS)
            )
            candidates.append(
                {
                    "ex_date": calendar_ex_date,
                    "pay_date": pay_date,
                    "dps_local": round(dps_val, 6),
                    "note": "อ้างอิงวัน XD จาก Yahoo Finance Calendar (รอการยืนยัน)",
                }
            )

    # 2) Include any upcoming dividends already present in `ticker.dividends`
    for f_date, f_dps in future_in_series:
        if today_th <= f_date <= horizon_end and not has_candidate_within(
            f_date, PROTECTED_WINDOW_DAYS
        ):
            candidates.append(
                {
                    "ex_date": f_date,
                    "pay_date": f_date + timedelta(days=DEFAULT_PAY_DATE_OFFSET_DAYS),
                    "dps_local": round(f_dps, 6),
                    "note": "ดึงวัน XD ล่วงหน้าจาก Yahoo Finance",
                }
            )

    # 3) Project 12 months ahead from historical 12-month pattern (+1 year from prior XD)
    # Using historical_15m shifted by +1 year and filtered to [today_th, today_th + 365d]
    # cleanly covers the exact next 12 months (including cycles ~360-365 days ago).
    for hist_date, hist_dps in historical_15m:
        projected_ex = add_one_year(hist_date)
        if not (today_th <= projected_ex <= horizon_end):
            continue
        if has_candidate_within(projected_ex, PROTECTED_WINDOW_DAYS):
            continue

        candidates.append(
            {
                "ex_date": projected_ex,
                "pay_date": projected_ex
                + timedelta(days=DEFAULT_PAY_DATE_OFFSET_DAYS),
                "dps_local": round(hist_dps, 6),
                "note": f"คาดการณ์จากรอบปันผลเดิมเมื่อ {hist_date.isoformat()}",
            }
        )

    candidates.sort(key=lambda item: item["ex_date"])
    return candidates


def is_protected_row(row: Dict[str, Any]) -> bool:
    """Return True if a row must NEVER be modified or deleted by the script."""
    status = str(row.get("status") or "").strip().upper()
    source = str(row.get("source") or "").strip().upper()
    return status in PROTECTED_STATUSES or source == MANUAL_SOURCE


def fetch_existing_symbol_rows(
    supabase: Client, symbol: str, window_start: date, window_end: date
) -> List[Dict[str, Any]]:
    res = (
        supabase.table("stock_dividend_calendar")
        .select("id, symbol, ex_date, pay_date, dps_local, status, source")
        .eq("symbol", symbol)
        .gte("ex_date", window_start.isoformat())
        .lte("ex_date", window_end.isoformat())
        .execute()
    )
    return list(res.data or [])


def sync_ticker_calendar(
    supabase: Client,
    ticker: Dict[str, Any],
    candidates: List[Dict[str, Any]],
    today_th: date,
) -> Dict[str, int]:
    """Upsert/update ESTIMATED rows for a single ticker while strictly protecting
    CONFIRMED, PAID, and MANUAL rows."""
    stats = {
        "inserted": 0,
        "updated": 0,
        "skipped_protected": 0,
        "replaced_auto": 0,
    }
    if not candidates:
        return stats

    ticker_id = ticker["id"]
    symbol = str(ticker["symbol"]).strip().upper()
    currency = str(ticker.get("currency") or "THB").strip().upper() or "THB"
    wht_pct = resolve_wht_pct(currency)
    now_iso = datetime.now(timezone.utc).isoformat()

    # Fetch existing rows covering +/- 30 days around the entire 12-month horizon
    window_start = today_th - timedelta(days=PROTECTED_WINDOW_DAYS + 10)
    window_end = today_th + timedelta(
        days=PROJECTION_HORIZON_DAYS + PROTECTED_WINDOW_DAYS + 10
    )
    existing_rows = fetch_existing_symbol_rows(
        supabase, symbol, window_start, window_end
    )

    protected_dates: List[date] = []
    auto_estimated_rows: List[Tuple[int, date]] = []

    for row in existing_rows:
        row_ex = parse_to_date(row.get("ex_date"))
        if row_ex is None:
            continue
        if is_protected_row(row):
            protected_dates.append(row_ex)
        else:
            row_id = row.get("id")
            if row_id is not None:
                auto_estimated_rows.append((int(row_id), row_ex))

    auto_by_date: Dict[date, int] = {ex_dt: row_id for row_id, ex_dt in auto_estimated_rows}

    for cand in candidates:
        cand_ex: date = cand["ex_date"]

        # CRITICAL PROTECTION:
        # Skip if ANY CONFIRMED / PAID / MANUAL row exists on the same date or within +/- 20 days
        has_protected_conflict = any(
            abs((p_date - cand_ex).days) <= PROTECTED_WINDOW_DAYS
            for p_date in protected_dates
        )
        if has_protected_conflict:
            stats["skipped_protected"] += 1
            continue

        payload = {
            "ticker_id": ticker_id,
            "symbol": symbol,
            "currency": currency,
            "ex_date": cand_ex.isoformat(),
            "pay_date": cand["pay_date"].isoformat(),
            "dps_local": cand["dps_local"],
            "wht_pct": wht_pct,
            "status": ESTIMATED_STATUS,
            "source": AUTO_SOURCE,
            "note": cand["note"],
            "updated_at": now_iso,
        }

        # Remove older auto-generated ESTIMATED rows in the same +/- 20 day cycle
        # (for example, when calendar shifts a projected date by a few days).
        stale_same_cycle_ids = [
            row_id
            for row_id, ex_dt in list(auto_estimated_rows)
            if ex_dt != cand_ex and abs((ex_dt - cand_ex).days) <= PROTECTED_WINDOW_DAYS
        ]
        if stale_same_cycle_ids:
            (
                supabase.table("stock_dividend_calendar")
                .delete()
                .in_("id", stale_same_cycle_ids)
                .eq("status", ESTIMATED_STATUS)
                .eq("source", AUTO_SOURCE)
                .execute()
            )
            stats["replaced_auto"] += len(stale_same_cycle_ids)
            stale_set = set(stale_same_cycle_ids)
            auto_estimated_rows = [
                (rid, dt) for rid, dt in auto_estimated_rows if rid not in stale_set
            ]
            auto_by_date = {dt: rid for rid, dt in auto_estimated_rows}

        existing_auto_id = auto_by_date.get(cand_ex)
        if existing_auto_id is not None:
            # Update existing auto-generated ESTIMATED row with defense-in-depth guards
            (
                supabase.table("stock_dividend_calendar")
                .update(payload)
                .eq("id", existing_auto_id)
                .eq("status", ESTIMATED_STATUS)
                .eq("source", AUTO_SOURCE)
                .execute()
            )
            stats["updated"] += 1
        else:
            # Insert new ESTIMATED row (unique key (symbol, ex_date) already verified free of protected rows)
            supabase.table("stock_dividend_calendar").insert(payload).execute()
            stats["inserted"] += 1

    return stats


def cleanup_stale_estimated_rows(
    supabase: Client, held_symbols: Set[str], today_th: date
) -> Dict[str, int]:
    """Delete ONLY auto-generated ESTIMATED (`source = 'YFINANCE'`) rows that:
    1. Belong to sold-out stocks (`symbol not in held_symbols`), OR
    2. Have `ex_date` older than 30 days in the past.

    NEVER touches `CONFIRMED`, `PAID`, or `MANUAL` rows.
    """
    stale_cutoff = today_th - timedelta(days=STALE_ESTIMATE_RETENTION_DAYS)

    res = (
        supabase.table("stock_dividend_calendar")
        .select("id, symbol, ex_date, status, source")
        .eq("status", ESTIMATED_STATUS)
        .eq("source", AUTO_SOURCE)
        .execute()
    )
    rows = list(res.data or [])

    ids_sold_out: List[int] = []
    ids_expired: List[int] = []

    for row in rows:
        # Defense-in-depth check in Python as well as SQL
        if is_protected_row(row):
            continue
        row_id = row.get("id")
        if row_id is None:
            continue

        sym = str(row.get("symbol") or "").strip().upper()
        ex_dt = parse_to_date(row.get("ex_date"))

        if sym not in held_symbols:
            ids_sold_out.append(int(row_id))
        elif ex_dt is not None and ex_dt < stale_cutoff:
            ids_expired.append(int(row_id))

    all_ids = ids_sold_out + ids_expired
    for start in range(0, len(all_ids), DELETE_BATCH_SIZE):
        batch = all_ids[start : start + DELETE_BATCH_SIZE]
        (
            supabase.table("stock_dividend_calendar")
            .delete()
            .in_("id", batch)
            .eq("status", ESTIMATED_STATUS)
            .eq("source", AUTO_SOURCE)
            .execute()
        )

    return {
        "deleted_sold_out": len(ids_sold_out),
        "deleted_expired": len(ids_expired),
    }


def main() -> int:
    supabase_url = os.environ.get("SUPABASE_URL", "").strip()
    supabase_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supabase_url or not supabase_key:
        print(
            "[ERROR] Missing required environment variables: "
            "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY",
            file=sys.stderr,
        )
        return 1

    today_th = datetime.now(TH_TZ).date()
    supabase: Client = create_client(supabase_url, supabase_key)

    try:
        held_tickers = fetch_held_tickers(supabase)
    except Exception as exc:
        print(
            f"[ERROR] Failed to fetch held tickers from watchlist_tickers: {exc}",
            file=sys.stderr,
        )
        return 1

    held_symbols: Set[str] = {
        str(t.get("symbol") or "").strip().upper()
        for t in held_tickers
        if t.get("symbol")
    }

    total_tickers = len(held_tickers)
    totals = {
        "processed": 0,
        "no_dividend": 0,
        "failed": 0,
        "inserted": 0,
        "updated": 0,
        "skipped_protected": 0,
        "replaced_auto": 0,
    }

    print(
        f"=== Starting Dividend Calendar Sync | date_th={today_th.isoformat()} | "
        f"held_tickers={total_tickers} ==="
    )

    for idx, ticker in enumerate(held_tickers, start=1):
        symbol = str(ticker.get("symbol") or "").strip().upper()
        market = str(ticker.get("market") or "N/A").strip()
        currency = str(ticker.get("currency") or "THB").strip().upper() or "THB"
        lookup_symbol = resolve_lookup_symbol(ticker)

        try:
            if not lookup_symbol:
                totals["failed"] += 1
                print(
                    f"[{idx}/{total_tickers}] SKIP {symbol} ({market}) | "
                    f"reason=empty symbol and price_symbol"
                )
                continue

            candidates = build_upcoming_candidates(lookup_symbol, today_th)
            totals["processed"] += 1

            if not candidates:
                totals["no_dividend"] += 1
                print(
                    f"[{idx}/{total_tickers}] NONE {symbol} ({market}/{currency}) -> "
                    f"{lookup_symbol} | no recent/upcoming dividends"
                )
                continue

            res_stats = sync_ticker_calendar(supabase, ticker, candidates, today_th)
            totals["inserted"] += res_stats["inserted"]
            totals["updated"] += res_stats["updated"]
            totals["skipped_protected"] += res_stats["skipped_protected"]
            totals["replaced_auto"] += res_stats["replaced_auto"]

            print(
                f"[{idx}/{total_tickers}] OK   {symbol} ({market}/{currency}) -> "
                f"{lookup_symbol} | candidates={len(candidates)} | "
                f"ins={res_stats['inserted']} upd={res_stats['updated']} "
                f"skip_protected={res_stats['skipped_protected']} "
                f"replaced_auto={res_stats['replaced_auto']}"
            )
        except Exception as exc:
            totals["failed"] += 1
            print(
                f"[{idx}/{total_tickers}] FAIL {symbol} ({market}) -> {lookup_symbol} | "
                f"error={exc}",
                file=sys.stderr,
            )
        finally:
            if idx < total_tickers:
                time.sleep(REQUEST_DELAY_SECONDS)

    # Cleanup stale/sold-out auto ESTIMATED rows (strictly excluding CONFIRMED/PAID/MANUAL)
    try:
        cleanup_stats = cleanup_stale_estimated_rows(supabase, held_symbols, today_th)
        print(
            f"=== Cleanup Auto ESTIMATED Rows | "
            f"sold_out_deleted={cleanup_stats['deleted_sold_out']} | "
            f"expired_30d_deleted={cleanup_stats['deleted_expired']} ==="
        )
    except Exception as exc:
        print(
            f"[WARN] Failed during stale ESTIMATED cleanup: {exc}",
            file=sys.stderr,
        )

    print(
        f"=== Dividend Calendar Sync Summary | "
        f"Processed: {totals['processed']}/{total_tickers} | "
        f"NoDiv: {totals['no_dividend']} | Failed: {totals['failed']} | "
        f"Inserted: {totals['inserted']} | Updated: {totals['updated']} | "
        f"SkippedProtected: {totals['skipped_protected']} ==="
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
