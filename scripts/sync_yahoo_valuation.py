"""Sync stock valuation metrics from Yahoo Finance into Supabase `watchlist_tickers`.

Updates ONLY the 7 valuation columns:
    - pe_ratio
    - dividend_yield
    - pbv_ratio
    - market_cap
    - valuation_currency
    - valuation_source
    - valuation_updated_at

Usage:
    python scripts/sync_yahoo_valuation.py --market ALL
    python scripts/sync_yahoo_valuation.py --market TH
"""

import argparse
import math
import os
import sys
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import yfinance as yf
from supabase import Client, create_client

MARKET_MAP: Dict[str, Optional[List[str]]] = {
    "ALL": None,
    "TH": ["SET", "mai"],
    "HK": ["HK"],
    "US": ["US"],
    "JP": ["TSE", "JP"],
}

MAX_RETRIES = 2
RETRY_BACKOFF_SECONDS = 1.5
REQUEST_DELAY_SECONDS = 1.0
INDEX_REQUEST_DELAY_SECONDS = 0.5

GLOBAL_MARKET_INDICES: List[Dict[str, str]] = [
    {"key": "SET", "yahoo_symbol": "^SET.BK", "label": "SET", "region": "TH"},
    {"key": "TSE", "yahoo_symbol": "^N225", "label": "TSE", "region": "JP"},
    {"key": "HSI", "yahoo_symbol": "^HSI", "label": "HSI", "region": "HK"},
    {"key": "CSI300", "yahoo_symbol": "000300.SS", "label": "CSI 300", "region": "CN"},
    {"key": "SP500", "yahoo_symbol": "^GSPC", "label": "S&P 500", "region": "US"},
    {"key": "NASDAQ", "yahoo_symbol": "^IXIC", "label": "Nasdaq", "region": "US"},
    {"key": "NYSE", "yahoo_symbol": "^NYA", "label": "NYSE", "region": "US"},
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Sync P/E, Dividend Yield, P/BV, and Market Cap from Yahoo Finance to Supabase."
    )
    parser.add_argument(
        "--market",
        type=str.upper,
        choices=list(MARKET_MAP.keys()),
        default="ALL",
        help="Market filter: ALL, TH (SET, mai), HK, US, JP (TSE, JP). Default: ALL.",
    )
    return parser.parse_args()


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


def first_positive(info: Dict[str, Any], keys: Tuple[str, ...]) -> Optional[float]:
    for key in keys:
        val = to_finite_float(info.get(key))
        if val is not None and val > 0:
            return val
    return None


def resolve_lookup_symbol(ticker: Dict[str, Any]) -> Tuple[Optional[str], str]:
    is_dr = bool(ticker.get("is_dr"))
    news_symbol = str(ticker.get("news_symbol") or "").strip()
    price_symbol = str(ticker.get("price_symbol") or "").strip()

    if is_dr and news_symbol:
        return news_symbol, "yahoo_finance_underlying"
    return (price_symbol or None), "yahoo_finance"


def extract_fast_info_market_cap(tk: yf.Ticker) -> Optional[float]:
    try:
        fast_info = tk.fast_info
        if fast_info is None:
            return None
        val = to_finite_float(fast_info.get("market_cap"))
        return val if val is not None and val > 0 else None
    except Exception:
        return None


def fetch_yahoo_valuation(
    lookup_symbol: str,
) -> Tuple[Dict[str, Any], Optional[float]]:
    """Fetch `Ticker.info` and fallback `fast_info.market_cap` with up to 2 retries."""
    last_error: Optional[Exception] = None
    last_info: Dict[str, Any] = {}
    last_fast_mcap: Optional[float] = None

    total_attempts = 1 + MAX_RETRIES
    for attempt in range(1, total_attempts + 1):
        try:
            tk = yf.Ticker(lookup_symbol)
            raw_info = tk.info
            info = raw_info if isinstance(raw_info, dict) else {}
            fast_mcap = extract_fast_info_market_cap(tk)

            price = first_positive(
                info, ("currentPrice", "regularMarketPrice", "previousClose")
            )
            market_cap = first_positive(info, ("marketCap",)) or fast_mcap

            if price is not None or market_cap is not None:
                return info, fast_mcap

            last_info = info
            last_fast_mcap = fast_mcap
        except Exception as exc:
            last_error = exc

        if attempt < total_attempts:
            time.sleep(RETRY_BACKOFF_SECONDS)

    if last_error is not None and not last_info and last_fast_mcap is None:
        raise last_error
    return last_info, last_fast_mcap


def build_valuation_payload(
    ticker: Dict[str, Any],
    info: Dict[str, Any],
    fast_info_mcap: Optional[float],
    valuation_source: str,
) -> Optional[Dict[str, Any]]:
    """Extract the 7 valuation columns; return None if both price and market_cap are unavailable."""
    price = first_positive(
        info, ("currentPrice", "regularMarketPrice", "previousClose")
    )
    raw_market_cap = first_positive(info, ("marketCap",))
    if raw_market_cap is None:
        raw_market_cap = fast_info_mcap

    # Data safety rule: never overwrite DB values with None when Yahoo returns neither price nor marketCap
    if price is None and raw_market_cap is None:
        return None

    raw_pe = first_positive(info, ("trailingPE", "forwardPE"))
    pe_ratio = round(raw_pe, 2) if raw_pe is not None else None

    div_rate = first_positive(info, ("dividendRate", "trailingAnnualDividendRate"))
    dividend_yield: Optional[float] = None
    if div_rate is not None and price is not None and price > 0:
        dividend_yield = round((div_rate / price) * 100.0, 2)
    else:
        raw_yield = to_finite_float(info.get("trailingAnnualDividendYield"))
        if raw_yield is not None and raw_yield >= 0:
            if raw_yield < 1.0:
                dividend_yield = round(raw_yield * 100.0, 2)
            else:
                dividend_yield = round(raw_yield, 2)

    raw_pbv = first_positive(info, ("priceToBook",))
    pbv_ratio = round(raw_pbv, 2) if raw_pbv is not None else None

    market_cap = round(raw_market_cap, 2) if raw_market_cap is not None else None

    info_currency = (
        info.get("currency").strip()
        if isinstance(info.get("currency"), str)
        else ""
    )
    fallback_currency = (
        ticker.get("currency").strip()
        if isinstance(ticker.get("currency"), str)
        else ""
    )
    valuation_currency = info_currency or fallback_currency or None

    return {
        "pe_ratio": pe_ratio,
        "dividend_yield": dividend_yield,
        "pbv_ratio": pbv_ratio,
        "market_cap": market_cap,
        "valuation_currency": valuation_currency,
        "valuation_source": valuation_source,
        "valuation_updated_at": datetime.now(timezone.utc).isoformat(),
    }


def fetch_active_tickers(supabase: Client, market_arg: str) -> List[Dict[str, Any]]:
    query = (
        supabase.table("watchlist_tickers")
        .select("id, symbol, market, currency, price_symbol, news_symbol, is_dr")
        .eq("is_active", True)
        .order("symbol")
    )
    markets = MARKET_MAP[market_arg]
    if markets is not None:
        query = query.in_("market", markets)

    res = query.execute()
    return list(res.data or [])


def sync_market_indices(supabase: Client, market_arg: str = "ALL") -> None:
    """Sync global market indices from Yahoo Finance into `portfolio_summary` (`id = 'main'`)."""
    normalized_market = (market_arg or "ALL").strip().upper()
    if normalized_market == "ALL":
        target_indices = list(GLOBAL_MARKET_INDICES)
    else:
        target_indices = [
            spec
            for spec in GLOBAL_MARKET_INDICES
            if spec["region"].upper() == normalized_market
        ]

    if not target_indices:
        print(
            f"=== Market Indices Sync skipped | market={normalized_market} (no matching indices) ==="
        )
        return

    existing_indices: Dict[str, Any] = {}
    try:
        res = (
            supabase.table("portfolio_summary")
            .select("market_indices")
            .eq("id", "main")
            .limit(1)
            .execute()
        )
        rows = list(res.data or [])
        if rows and isinstance(rows[0].get("market_indices"), dict):
            existing_indices = dict(rows[0]["market_indices"])
    except Exception as exc:
        print(
            f"[WARN] Failed to read existing market_indices from portfolio_summary: {exc}",
            file=sys.stderr,
        )

    total_indices = len(target_indices)
    updated_indices: Dict[str, Dict[str, Any]] = {}
    failed_count = 0

    print(
        f"=== Starting Market Indices Sync | market={normalized_market} | total={total_indices} ==="
    )

    for idx, spec in enumerate(target_indices, start=1):
        key = spec["key"]
        yahoo_symbol = spec["yahoo_symbol"]
        label = spec["label"]
        region = spec["region"]

        try:
            hist = yf.Ticker(yahoo_symbol).history(period="5d")
            if hist is None or hist.empty or "Close" not in hist.columns:
                raise ValueError("empty history or missing Close column")

            close_series = hist["Close"].dropna()
            closes = [
                c
                for c in (to_finite_float(v) for v in close_series.tolist())
                if c is not None
            ]
            if not closes:
                raise ValueError("no valid numeric Close prices")

            latest_close = closes[-1]
            prev_close = closes[-2] if len(closes) >= 2 else None

            value = round(latest_close, 2)
            if prev_close is not None and prev_close != 0:
                raw_change = latest_close - prev_close
                change: Optional[float] = round(raw_change, 2)
                change_pct: Optional[float] = round((raw_change / prev_close) * 100.0, 2)
            else:
                change = None
                change_pct = None

            updated_at = datetime.now(timezone.utc).isoformat()

            updated_indices[key] = {
                "label": label,
                "region": region,
                "yahoo_symbol": yahoo_symbol,
                "value": value,
                "change": change,
                "change_pct": change_pct,
                "updated_at": updated_at,
            }

            print(
                f"[{idx}/{total_indices}] OK   {key} ({label} | {region}) -> {yahoo_symbol} | "
                f"value={value} | change={change} ({change_pct}%)"
            )
        except Exception as exc:
            failed_count += 1
            print(
                f"[WARN] [{idx}/{total_indices}] SKIP {key} ({label} | {region}) -> {yahoo_symbol} | "
                f"error={exc}",
                file=sys.stderr,
            )
        finally:
            time.sleep(INDEX_REQUEST_DELAY_SECONDS)

    if not updated_indices:
        print(
            "[WARN] No market indices were fetched successfully; portfolio_summary unchanged.",
            file=sys.stderr,
        )
        return

    merged_indices: Dict[str, Any] = {}
    for spec in GLOBAL_MARKET_INDICES:
        key = spec["key"]
        if key in updated_indices:
            merged_indices[key] = updated_indices[key]
        elif key in existing_indices:
            merged_indices[key] = existing_indices[key]
    for key, val in existing_indices.items():
        if key not in merged_indices:
            merged_indices[key] = val

    update_payload: Dict[str, Any] = {"market_indices": merged_indices}
    if "SET" in updated_indices:
        set_entry = updated_indices["SET"]
        update_payload["set_index_value"] = set_entry["value"]
        update_payload["set_index_change"] = set_entry["change"]
        update_payload["set_index_change_pct"] = set_entry["change_pct"]
        update_payload["set_index_updated_at"] = set_entry["updated_at"]

    try:
        supabase.table("portfolio_summary").update(update_payload).eq(
            "id", "main"
        ).execute()
        print(
            f"=== Market Indices Sync Summary | Updated: {len(updated_indices)} | "
            f"Failed: {failed_count} | Total: {total_indices} ==="
        )
    except Exception as exc:
        print(
            f"[WARN] Failed to update portfolio_summary.market_indices: {exc}",
            file=sys.stderr,
        )


def main() -> int:
    args = parse_args()

    supabase_url = os.environ.get("SUPABASE_URL", "").strip()
    supabase_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supabase_url or not supabase_key:
        print(
            "[ERROR] Missing required environment variables: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY",
            file=sys.stderr,
        )
        return 1

    supabase: Client = create_client(supabase_url, supabase_key)
    tickers = fetch_active_tickers(supabase, args.market)

    total_count = len(tickers)
    updated_count = 0
    failed_count = 0

    print(
        f"=== Starting Yahoo Valuation Sync | market={args.market} | total={total_count} ==="
    )

    for idx, ticker in enumerate(tickers, start=1):
        symbol = ticker.get("symbol", "UNKNOWN")
        market = ticker.get("market", "N/A")
        lookup_symbol, valuation_source = resolve_lookup_symbol(ticker)

        try:
            if not lookup_symbol:
                failed_count += 1
                print(
                    f"[{idx}/{total_count}] SKIP {symbol} ({market}) | "
                    f"reason=missing lookup symbol (price_symbol/news_symbol)"
                )
                continue

            info, fast_info_mcap = fetch_yahoo_valuation(lookup_symbol)
            payload = build_valuation_payload(
                ticker=ticker,
                info=info,
                fast_info_mcap=fast_info_mcap,
                valuation_source=valuation_source,
            )

            if payload is None:
                failed_count += 1
                print(
                    f"[{idx}/{total_count}] SKIP {symbol} ({market}) -> {lookup_symbol} | "
                    f"reason=no price and no marketCap from Yahoo Finance (DB unchanged)"
                )
                continue

            supabase.table("watchlist_tickers").update(payload).eq(
                "id", ticker["id"]
            ).execute()
            updated_count += 1

            print(
                f"[{idx}/{total_count}] OK   {symbol} ({market}) -> {lookup_symbol} "
                f"[{valuation_source}] | "
                f"P/E={payload['pe_ratio']} | Div%={payload['dividend_yield']} | "
                f"P/BV={payload['pbv_ratio']} | MCap={payload['market_cap']} "
                f"{payload['valuation_currency'] or ''}"
            )
        except Exception as exc:
            failed_count += 1
            print(
                f"[{idx}/{total_count}] FAIL {symbol} ({market}) -> {lookup_symbol} | "
                f"error={exc}",
                file=sys.stderr,
            )
        finally:
            if idx < total_count:
                time.sleep(REQUEST_DELAY_SECONDS)

    print(
        f"=== Valuation Sync Summary | Updated: {updated_count} | "
        f"Failed: {failed_count} | Total: {total_count} ==="
    )

    sync_market_indices(supabase, args.market)
    return 0


if __name__ == "__main__":
    sys.exit(main())
