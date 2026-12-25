#!/usr/bin/env python3
"""
Backfill 2-year daily stock price history (period="2y", interval="1d") from
Yahoo Finance into Supabase `stock_prices` so every ticker has sufficient
trading days to compute EMA 200.

Schema & conflict key matched 1:1 with `stock_briefing_pipeline.py`:
  Table: stock_prices
  Columns:
    ticker_id, trade_date, currency, open_price, high_price,
    low_price, close_price, volume, data_source
  Unique constraint / on_conflict:
    ticker_id,trade_date

Safety guarantees:
  - Uses ONLY SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from environment vars.
  - NEVER deletes or truncates existing rows in `stock_prices`.
  - Isolates per-ticker errors with try/except so a failing ticker cannot abort the run.
  - Handles pandas MultiIndex columns from yfinance safely.
"""

import argparse
import math
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import yfinance as yf
from supabase import Client, create_client

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass


# ==============================================================================
# Configuration
# ==============================================================================
TZ_BANGKOK = timezone(timedelta(hours=7))
DEFAULT_PERIOD = "2y"
DEFAULT_INTERVAL = "1d"
DEFAULT_BATCH_SIZE = 300
MIN_BATCH_SIZE = 50
MAX_BATCH_SIZE = 500
RATE_LIMIT_SLEEP_SECONDS = 0.4
DATA_SOURCE_LABEL = "yahoo_finance"
EMA200_MIN_TRADING_DAYS = 200
OHLCV_FIELDS = ("Open", "High", "Low", "Close", "Volume")


def create_supabase_client() -> Client:
    supabase_url = os.environ.get("SUPABASE_URL", "").strip()
    supabase_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supabase_url or not supabase_key:
        raise RuntimeError(
            "Missing required environment variables: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"
        )
    return create_client(supabase_url, supabase_key)


# ==============================================================================
# Numeric & DataFrame Normalization Helpers
# ==============================================================================
def _safe_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        # Handle 1-element pandas Series if duplicate columns ever slipped through
        if hasattr(val, "iloc"):
            if len(val) == 0:
                return None
            val = val.iloc[0]
        num = float(val)
        if not math.isfinite(num):
            return None
        return num
    except (TypeError, ValueError):
        return None


def _safe_int(val: Any, default: int = 0) -> int:
    num = _safe_float(val)
    if num is None or num < 0:
        return default
    return int(num)


def _format_trade_date(idx: Any) -> Optional[str]:
    if idx is None:
        return None
    try:
        if hasattr(idx, "strftime"):
            return idx.strftime("%Y-%m-%d")
        raw = str(idx).strip()[:10]
        if len(raw) == 10 and raw[4] == "-" and raw[7] == "-":
            return raw
    except Exception:
        return None
    return None


def _normalize_ohlcv_dataframe(df: Any) -> Any:
    """
    Safely flatten pandas MultiIndex columns returned by yfinance (e.g.
    `('Close', 'AAPL')` or `('AAPL', 'Close')`) into standard single-level
    column names: Open, High, Low, Close, Volume.
    """
    if df is None or getattr(df, "empty", True):
        return df

    columns = getattr(df, "columns", None)
    if columns is None:
        return df

    # Detect MultiIndex without importing pandas explicitly
    if getattr(columns, "nlevels", 1) > 1:
        df = df.copy()
        new_cols: List[str] = []
        ohlcv_lookup = {name.lower(): name for name in OHLCV_FIELDS}
        for col in columns:
            if isinstance(col, tuple):
                matched = None
                for part in col:
                    part_str = str(part).strip()
                    if part_str.lower() in ohlcv_lookup:
                        matched = ohlcv_lookup[part_str.lower()]
                        break
                if matched is None:
                    non_empty = [str(part).strip() for part in col if str(part).strip()]
                    matched = non_empty[0] if non_empty else ""
                new_cols.append(matched)
            else:
                new_cols.append(str(col).strip())
        df.columns = new_cols

    # Deduplicate column names if flattening produced duplicates (keep first)
    if getattr(df.columns, "duplicated", None) is not None and df.columns.duplicated().any():
        df = df.loc[:, ~df.columns.duplicated(keep="first")]

    return df


# ==============================================================================
# Core Fetch & Upsert Logic
# ==============================================================================
def fetch_watchlist_tickers(
    supabase: Client,
    active_only: bool = False,
    symbol_filters: Optional[List[str]] = None,
) -> List[Dict[str, Any]]:
    query = (
        supabase.table("watchlist_tickers")
        .select("id, symbol, price_symbol, market, currency, is_active")
        .order("symbol")
    )
    if active_only:
        query = query.eq("is_active", True)

    res = query.execute()
    tickers = res.data or []

    if symbol_filters:
        allowed = {s.strip().upper() for s in symbol_filters if s.strip()}
        tickers = [
            t
            for t in tickers
            if str(t.get("symbol") or "").strip().upper() in allowed
            or str(t.get("price_symbol") or "").strip().upper() in allowed
        ]

    return tickers


def fetch_yahoo_2y_rows(
    ticker_id: Any,
    price_symbol: str,
    currency: str,
    period: str = DEFAULT_PERIOD,
) -> List[Dict[str, Any]]:
    """
    Fetch daily OHLCV history from yfinance using `period` (default: '2y')
    and normalize rows to match Supabase `stock_prices` columns.
    """
    hist = yf.Ticker(price_symbol).history(
        period=period,
        interval=DEFAULT_INTERVAL,
        auto_adjust=False,
    )
    hist = _normalize_ohlcv_dataframe(hist)

    if hist is None or hist.empty or "Close" not in hist.columns:
        return []

    hist = hist.dropna(subset=["Close"])
    if hist.empty:
        return []

    rows_by_date: Dict[str, Dict[str, Any]] = {}
    for idx, row in hist.iterrows():
        close_p = _safe_float(row.get("Close"))
        if close_p is None or close_p <= 0:
            continue

        trade_date = _format_trade_date(idx)
        if not trade_date:
            continue

        open_p = _safe_float(row.get("Open"))
        high_p = _safe_float(row.get("High"))
        low_p = _safe_float(row.get("Low"))
        volume_val = _safe_int(row.get("Volume"), 0)

        rows_by_date[trade_date] = {
            "ticker_id": ticker_id,
            "trade_date": trade_date,
            "currency": currency,
            "open_price": round(open_p, 4) if open_p is not None and open_p > 0 else None,
            "high_price": round(high_p, 4) if high_p is not None and high_p > 0 else None,
            "low_price": round(low_p, 4) if low_p is not None and low_p > 0 else None,
            "close_price": round(close_p, 4),
            "volume": volume_val,
            "data_source": DATA_SOURCE_LABEL,
        }

    return [rows_by_date[d] for d in sorted(rows_by_date.keys())]


def upsert_price_rows_in_batches(
    supabase: Client,
    rows: List[Dict[str, Any]],
    batch_size: int = DEFAULT_BATCH_SIZE,
) -> int:
    if not rows:
        return 0

    upserted = 0
    for start in range(0, len(rows), batch_size):
        batch = rows[start : start + batch_size]
        supabase.table("stock_prices").upsert(
            batch, on_conflict="ticker_id,trade_date"
        ).execute()
        upserted += len(batch)
    return upserted


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Backfill 2-year daily stock prices into Supabase stock_prices for EMA 200."
    )
    parser.add_argument(
        "--period",
        type=str,
        default=DEFAULT_PERIOD,
        help="yfinance period string (default: 2y)",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=DEFAULT_BATCH_SIZE,
        help=f"Upsert batch size ({MIN_BATCH_SIZE}-{MAX_BATCH_SIZE}, default: {DEFAULT_BATCH_SIZE})",
    )
    parser.add_argument(
        "--symbols",
        type=str,
        default="",
        help="Optional comma-separated symbols or price_symbols to backfill (empty = all)",
    )
    parser.add_argument(
        "--active-only",
        action="store_true",
        help="Only backfill rows in watchlist_tickers with is_active = true",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch and validate data without writing to Supabase",
    )
    args = parser.parse_args()
    if args.batch_size < MIN_BATCH_SIZE or args.batch_size > MAX_BATCH_SIZE:
        parser.error(f"--batch-size must be between {MIN_BATCH_SIZE} and {MAX_BATCH_SIZE}")
    return args


def main() -> None:
    args = parse_args()
    now_bkk = datetime.now(TZ_BANGKOK).strftime("%Y-%m-%d %H:%M:%S UTC+7")
    symbol_filters = [s.strip() for s in args.symbols.split(",") if s.strip()]

    print(
        f"=== Stock Prices 2Y Backfill | {now_bkk} | period={args.period} | "
        f"batch_size={args.batch_size} | active_only={args.active_only} | "
        f"dry_run={args.dry_run} ==="
    )

    supabase = create_supabase_client()
    tickers = fetch_watchlist_tickers(
        supabase,
        active_only=args.active_only,
        symbol_filters=symbol_filters or None,
    )

    if not tickers:
        print("[INFO] ไม่พบรายชื่อหุ้นใน watchlist_tickers ตามเงื่อนไขที่ระบุ")
        return

    print(f"พบหุ้นทั้งหมด {len(tickers)} ตัวใน watchlist_tickers")

    succeeded = 0
    empty_tickers: List[str] = []
    failed_tickers: List[Tuple[str, str]] = []
    under_200_days: List[Tuple[str, int]] = []
    total_rows_upserted = 0

    for idx, ticker in enumerate(tickers, start=1):
        ticker_id = ticker["id"]
        symbol = str(ticker.get("symbol") or ticker_id).strip()
        price_symbol = str(ticker.get("price_symbol") or symbol).strip()
        market = str(ticker.get("market") or "").strip()
        currency = str(ticker.get("currency") or "THB").strip()

        try:
            rows = fetch_yahoo_2y_rows(
                ticker_id=ticker_id,
                price_symbol=price_symbol,
                currency=currency,
                period=args.period,
            )

            if not rows:
                empty_tickers.append(f"{symbol} ({price_symbol})")
                print(
                    f"[{idx:02d}/{len(tickers):02d}] [EMPTY] {symbol} ({price_symbol}, {market}) "
                    f"-> ไม่พบข้อมูลราคาปิดที่ใช้ได้"
                )
                continue

            first_date = rows[0]["trade_date"]
            last_date = rows[-1]["trade_date"]
            day_count = len(rows)

            if args.dry_run:
                upserted = day_count
                action_label = "DRY-RUN"
            else:
                upserted = upsert_price_rows_in_batches(
                    supabase, rows, batch_size=args.batch_size
                )
                action_label = "OK"

            succeeded += 1
            total_rows_upserted += upserted

            ema_tag = "EMA200-READY" if day_count >= EMA200_MIN_TRADING_DAYS else f"<200d ({day_count}d)"
            if day_count < EMA200_MIN_TRADING_DAYS:
                under_200_days.append((symbol, day_count))

            print(
                f"[{idx:02d}/{len(tickers):02d}] [{action_label}] {symbol} ({price_symbol}, {market}): "
                f"{upserted} วันทำการ ({first_date} -> {last_date}) [{ema_tag}]"
            )
        except Exception as exc:
            failed_tickers.append((f"{symbol} ({price_symbol})", str(exc)))
            print(
                f"[{idx:02d}/{len(tickers):02d}] [ERROR] {symbol} ({price_symbol}, {market}): {exc}"
            )
        finally:
            time.sleep(RATE_LIMIT_SLEEP_SECONDS)

    print("\n" + "=" * 72)
    print(
        f"สรุปผล Backfill ({args.period}): สำเร็จ {succeeded}/{len(tickers)} ตัว | "
        f"ไม่พบข้อมูล {len(empty_tickers)} ตัว | ผิดพลาด {len(failed_tickers)} ตัว | "
        f"รวมแถวที่เขียน {total_rows_upserted:,} แถว"
    )
    if under_200_days:
        details = ", ".join(f"{sym} ({cnt}d)" for sym, cnt in under_200_days)
        print(f"[NOTE] หุ้นที่มีวันทำการน้อยกว่า {EMA200_MIN_TRADING_DAYS} วัน (เช่น IPO ใหม่): {details}")
    if empty_tickers:
        print(f"[WARN] ไม่พบข้อมูลราคา: {', '.join(empty_tickers)}")
    if failed_tickers:
        print("[WARN] รายการที่เกิดข้อผิดพลาด:")
        for label, err in failed_tickers:
            print(f"  - {label}: {err}")
    print("=" * 72)

    if succeeded == 0 and failed_tickers:
        sys.exit(1)


if __name__ == "__main__":
    main()
