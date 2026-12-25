import os
import sys
import json
import math
import time
import argparse
import urllib.parse
from datetime import date, datetime, timedelta, timezone
from typing import Optional, List, Dict, Any, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import requests
import feedparser
import yfinance as yf
from supabase import create_client, Client
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

# ==============================================================================
# 1. การตั้งค่า Environment Variables & Clients
# ==============================================================================
SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
GEMINI_API_KEY = os.environ["GEMINI_API_KEY"]
FINNHUB_API_KEY = os.getenv("FINNHUB_API_KEY", "")

# การตั้งค่า LINE Messaging API (ไม่บังคับ หากยังไม่ตั้งค่าจะข้ามการส่ง LINE อัตโนมัติ)
LINE_CHANNEL_ACCESS_TOKEN = os.getenv("LINE_CHANNEL_ACCESS_TOKEN", "")
LINE_USER_ID = os.getenv("LINE_USER_ID", "")
DASHBOARD_URL = os.getenv("DASHBOARD_URL", "https://ai-stock-briefing-web.nisit-pea.workers.dev/")

# ตัวแปรควบคุมการรันจาก GitHub Actions (เช่น 'TSE_HK', 'SET_MAI', 'US', 'ALL')
MARKET_GROUP = os.getenv("MARKET_GROUP", "ALL")
BRIEFING_TYPE = os.getenv("BRIEFING_TYPE", "daily")  # 'daily' หรือ 'weekly'
PROMPT_VERSION = "v1.0"

# โมเดลหลักและโมเดลสำรอง (อ้างอิง Google AI Studio Free Tier)
PRIMARY_GEMINI_MODEL = os.getenv("GEMINI_PRIMARY_MODEL", "gemini-3.5-flash-lite")
FALLBACK_GEMINI_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
gemini_client = genai.Client(api_key=GEMINI_API_KEY)

HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
TZ_BANGKOK = timezone(timedelta(hours=7))

# ชื่อบริษัทสำรองสำหรับหุ้นที่ Yahoo Finance มักไม่คืนค่าหรือคืนค่าไม่สมบูรณ์
CUSTOM_COMPANY_NAMES: Dict[str, str] = {
    "88TH": "88(Thailand) Public Company Limited",
    "AUCT": "Union Auction Public Company Limited",
    "ICN": "Information and Communication Networks Public Company Limited",
    "KIAT": "Kiattana Transport Public Company Limited",
    "0818": "Hi Sun Technology (China) Limited",
    "1522": "BII Railway Transportation Technology Holdings Company Limited",
    "6324": "Harmonic Drive Systems Inc.",
}


# ==============================================================================
# 2. โครงสร้าง Structured Output สำหรับ Gemini API (บังคับ Schema ชัดเจน)
# ==============================================================================
class KeyDevelopmentItem(BaseModel):
    point_th: str = Field(description="สรุปประเด็นข่าวสำคัญเป็นภาษาไทย กระชับ ตรงประเด็น ห้ามแต่งตัวเลขเอง")
    source_title: str = Field(description="หัวข้อข่าวต้นฉบับที่ใช้อ้างอิง")
    source_url: str = Field(description="URL ของข่าวต้นฉบับจากรายการที่ส่งให้เท่านั้น")


class StockBriefingSchema(BaseModel):
    has_major_news: bool = Field(
        description="true หากมีข่าวสารที่มีนัยสำคัญเกี่ยวกับบริษัทนี้โดยตรง, false หากไม่มีข่าวใหม่หรือมีแต่ข่าวทั่วไปที่ไม่เกี่ยวกับบริษัท"
    )
    headline_th: str = Field(
        description="พาดหัวสรุปสั้นๆ ภาษาไทย (หาก has_major_news เป็น false ให้ตอบว่า 'ไม่มีข่าวสำคัญ')"
    )
    key_developments: List[KeyDevelopmentItem] = Field(
        description="รายการประเด็นข่าวสำคัญพร้อมลิงก์อ้างอิงรายประเด็น (ว่างได้หากไม่มีข่าวสำคัญ)"
    )
    analyst_view_th: str = Field(
        description="สรุปมุมมองนักวิเคราะห์หรือเป้าหมายราคาที่ปรากฏในข่าวเท่านั้น หากไม่มีในข่าวให้ระบุว่า 'ไม่มีข้อมูลความเห็นนักวิเคราะห์ในรอบข่าวนี้'"
    )
    portfolio_action_note_th: str = Field(
        description="ข้อสังเกตเชิงเปรียบเทียบกับข้อมูลพอร์ต (Cost/Target) ที่ส่งให้ โดยอ้างอิงเฉพาะตัวเลขจริงที่ส่งให้ ห้ามคำนวณตัวเลขใหม่เอง"
    )
    bull_case_th: str = Field(description="ปัจจัยหนุนจากข่าว (หากไม่มีข่าวสำคัญให้ระบุ '-')")
    bear_case_th: str = Field(description="ปัจจัยเสี่ยงจากข่าว (หากไม่มีข่าวสำคัญให้ระบุ '-')")
    sentiment: str = Field(description="ต้องเป็นหนึ่งในสามค่านี้เท่านั้น: 'Bullish', 'Neutral', 'Bearish'")


# ==============================================================================
# 3. ฟังก์ชันจัดการวันหยุดตลาด, โซนเวลาตลาด และบันทึก Log
# ==============================================================================
# (IANA timezone, fallback UTC offset hours, local market close cutoff (hour, minute))
_MARKET_SCHEDULE_META: Dict[str, Tuple[str, int, Tuple[int, int]]] = {
    "SET": ("Asia/Bangkok", 7, (16, 40)),
    "MAI": ("Asia/Bangkok", 7, (16, 40)),
    "HK": ("Asia/Hong_Kong", 8, (16, 15)),
    "HKEX": ("Asia/Hong_Kong", 8, (16, 15)),
    "TSE": ("Asia/Tokyo", 9, (15, 35)),
    "JP": ("Asia/Tokyo", 9, (15, 35)),
    "US": ("America/New_York", -5, (16, 15)),
}


def _get_market_tz(market: str):
    key = str(market or "").strip().upper()
    iana_name, fallback_offset_h, _ = _MARKET_SCHEDULE_META.get(
        key, ("Asia/Bangkok", 7, (16, 40))
    )
    try:
        return ZoneInfo(iana_name)
    except ZoneInfoNotFoundError:
        return timezone(timedelta(hours=fallback_offset_h))


def _get_market_close_cutoff(market: str) -> Tuple[int, int]:
    key = str(market or "").strip().upper()
    _, _, cutoff = _MARKET_SCHEDULE_META.get(key, ("Asia/Bangkok", 7, (16, 40)))
    return cutoff


def _get_market_local_date_str(
    market: str, now_utc: Optional[datetime] = None
) -> str:
    ref_utc = now_utc or datetime.now(timezone.utc)
    return ref_utc.astimezone(_get_market_tz(market)).strftime("%Y-%m-%d")


def _is_unclosed_intraday_bar(
    trade_date_str: str, market: str, now_utc: Optional[datetime] = None
) -> bool:
    """
    ตรวจสอบว่าแท่งราคาของ trade_date_str เป็นแท่งระหว่างวันที่ตลาดยังไม่ปิดหรือไม่
    ป้องกันไม่ให้ราคาระหว่างวัน (Intraday) หรือวันที่ล่วงหน้าถูกบันทึกทับเป็นราคาปิด
    """
    ref_utc = now_utc or datetime.now(timezone.utc)
    now_local = ref_utc.astimezone(_get_market_tz(market))
    local_today_str = now_local.strftime("%Y-%m-%d")

    if trade_date_str > local_today_str:
        return True
    if trade_date_str == local_today_str:
        close_hour, close_minute = _get_market_close_cutoff(market)
        if (now_local.hour, now_local.minute) < (close_hour, close_minute):
            return True
    return False


def get_target_markets(market_group: str) -> List[str]:
    normalized = str(market_group or "ALL").strip().upper()
    mapping = {
        "ASIA": ["SET", "mai", "HK", "TSE"],
        "TSE_HK": ["TSE", "HK"],
        "SET_MAI": ["SET", "mai"],
        "US": ["US"],
        "ALL": ["SET", "mai", "US", "TSE", "HK"],
    }
    return mapping.get(normalized, ["SET", "mai", "US", "TSE", "HK"])


def is_market_holiday(market: str, check_date_str: str) -> bool:
    res = (
        supabase.table("market_holidays")
        .select("id")
        .eq("market", market)
        .eq("holiday_date", check_date_str)
        .execute()
    )
    return len(res.data) > 0


def start_pipeline_log(job_name: str, market_group: str) -> str:
    res = (
        supabase.table("pipeline_run_logs")
        .insert({
            "job_name": job_name,
            "market_group": market_group,
            "status": "running",
        })
        .execute()
    )
    return res.data[0]["id"]


def finish_pipeline_log(
    log_id: str,
    status: str,
    tickers_processed: int,
    news_fetched: int,
    briefings_created: int,
    error_message: Optional[str] = None,
):
    supabase.table("pipeline_run_logs").update({
        "status": status,
        "tickers_processed": tickers_processed,
        "news_fetched_count": news_fetched,
        "briefings_created_count": briefings_created,
        "error_message": error_message,
        "finished_at": datetime.now(timezone.utc).isoformat(),
    }).eq("id", log_id).execute()


# ==============================================================================
# 3.5 อัปเดตชื่อบริษัท (company_name) ให้ครบทุกตัวใน watchlist_tickers
# ==============================================================================
def resolve_and_save_company_name(ticker: Dict[str, Any]) -> Optional[str]:
    symbol = str(ticker.get("symbol") or "").strip().upper()
    current_name = str(ticker.get("company_name") or "").strip()
    is_dr = bool(ticker.get("is_dr"))
    price_symbol = ticker.get("price_symbol") or symbol
    news_symbol = ticker.get("news_symbol") or symbol
    market = ticker.get("market")

    resolved_name: Optional[str] = None

    # 1) ใช้ชื่อที่กำหนดไว้เฉพาะสำหรับหุ้นที่ Yahoo Finance ดึงไม่ครบ
    if symbol in CUSTOM_COMPANY_NAMES:
        resolved_name = CUSTOM_COMPANY_NAMES[symbol]
    # 2) หากในฐานข้อมูลมีชื่อบริษัทที่สมบูรณ์อยู่แล้วให้ใช้ค่าเดิม
    elif current_name and current_name != "-" and current_name.upper() != symbol:
        return current_name
    # 3) ดึงชื่อบริษัทจาก Yahoo Finance (หุ้น DR ดึงจากหุ้นแม่ news_symbol)
    else:
        lookup_symbol = news_symbol if is_dr else price_symbol
        try:
            info = yf.Ticker(lookup_symbol).info or {}
            raw_name = (info.get("longName") or info.get("shortName") or "").strip()
            if raw_name and raw_name != "-" and raw_name.upper() != lookup_symbol.upper():
                resolved_name = f"{raw_name} (DR)" if is_dr and "(DR)" not in raw_name.upper() else raw_name
        except Exception as e:
            print(f"  [CompanyName-Yahoo Warning] {lookup_symbol}: {e}")

        # 4) ตัวสำรองสำหรับหุ้น US ผ่าน Finnhub Profile
        if not resolved_name and FINNHUB_API_KEY and (market == "US" or (is_dr and not news_symbol.endswith((".HK", ".T")))):
            try:
                resp = requests.get(
                    "https://finnhub.io/api/v1/stock/profile2",
                    params={"symbol": news_symbol, "token": FINNHUB_API_KEY},
                    timeout=10,
                )
                if resp.status_code == 200:
                    fh_name = (resp.json().get("name") or "").strip()
                    if fh_name:
                        resolved_name = f"{fh_name} (DR)" if is_dr and "(DR)" not in fh_name.upper() else fh_name
            except Exception as e:
                print(f"  [CompanyName-Finnhub Warning] {news_symbol}: {e}")

    if resolved_name and resolved_name != current_name:
        try:
            supabase.table("watchlist_tickers").update({
                "company_name": resolved_name
            }).eq("id", ticker["id"]).execute()
            ticker["company_name"] = resolved_name
            print(f"  [CompanyName] อัปเดตชื่อบริษัท -> {resolved_name}")
        except Exception as e:
            print(f"  [CompanyName-DB Error] {symbol}: {e}")

    return ticker.get("company_name")


# ==============================================================================
# 4. Data Adapters: ดึงราคาปิด (Yahoo Finance + Finnhub Quote Fallback)
# ==============================================================================
OHLCV_FIELDS = ("Open", "High", "Low", "Close", "Volume")


def _safe_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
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


def _normalize_ohlcv_dataframe(df: Any) -> Any:
    """แปลง MultiIndex columns ของ yfinance ให้เป็นคอลัมน์มาตรฐาน Open/High/Low/Close/Volume"""
    if df is None or getattr(df, "empty", True):
        return df

    columns = getattr(df, "columns", None)
    if columns is None:
        return df

    if getattr(columns, "nlevels", 1) > 1:
        df = df.copy()
        ohlcv_lookup = {name.lower(): name for name in OHLCV_FIELDS}
        new_cols: List[str] = []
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

    if getattr(df.columns, "duplicated", None) is not None and df.columns.duplicated().any():
        df = df.loc[:, ~df.columns.duplicated(keep="first")]

    return df


MIN_BACKFILL_TRADING_DAYS = 120
MAX_INCREMENTAL_GAP_DAYS = 5
BACKFILL_PERIOD = "180d"
INCREMENTAL_PERIOD = "5d"


def _get_existing_price_stats(ticker_id: Any) -> Tuple[Optional[int], Optional[str]]:
    """ตรวจสอบจำนวนวันทำการและวันที่ล่าสุดที่มีประวัติราคาอยู่แล้วในตาราง stock_prices ของ ticker_id"""
    try:
        res = (
            supabase.table("stock_prices")
            .select("trade_date", count="exact")
            .eq("ticker_id", ticker_id)
            .order("trade_date", desc=True)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        existing_days = (
            int(res.count) if getattr(res, "count", None) is not None else len(rows)
        )
        latest_date_str = rows[0].get("trade_date") if rows else None
        return existing_days, latest_date_str
    except Exception as e:
        print(f"  [WARN] ตรวจสอบประวัติราคาใน stock_prices ไม่สำเร็จ ({ticker_id}): {e}")
        return None, None


def fetch_and_save_price(ticker: Dict[str, Any], days: int = 5) -> Optional[Dict[str, Any]]:
    ticker_id = ticker["id"]
    symbol = str(ticker.get("symbol") or ticker_id).strip()
    market = ticker["market"]
    currency = ticker["currency"]
    price_symbol = str(ticker.get("price_symbol") or symbol).strip()
    news_symbol = str(ticker.get("news_symbol") or symbol).strip()
    requested_days = max(1, int(days))

    try:
        # Auto-Backfill + Gap-Fill + Incremental:
        # ตรวจสอบจำนวนแถวและวันที่ล่าสุดใน stock_prices ของ ticker_id ก่อนยิง yfinance
        existing_days, latest_date_str = _get_existing_price_stats(ticker_id)
        today_utc = datetime.now(timezone.utc).date()
        gap_days: Optional[int] = None
        if latest_date_str:
            try:
                gap_days = (today_utc - date.fromisoformat(str(latest_date_str)[:10])).days
            except ValueError:
                gap_days = None

        if existing_days is not None:
            if (
                existing_days < MIN_BACKFILL_TRADING_DAYS
                or gap_days is None
                or gap_days > MAX_INCREMENTAL_GAP_DAYS
            ):
                fetch_period = BACKFILL_PERIOD
                is_backfill = True
                mode_label = (
                    "Auto-Backfill"
                    if existing_days < MIN_BACKFILL_TRADING_DAYS
                    else "Gap-Fill"
                )
                print(
                    f"  [Price Mode] {mode_label} {symbol}: existing={existing_days}, latest={latest_date_str}, gap_days={gap_days} -> period={fetch_period}"
                )
            else:
                fetch_period = INCREMENTAL_PERIOD
                is_backfill = False
                print(
                    f"  [Price Mode] Incremental {symbol}: existing={existing_days}, latest={latest_date_str}, gap_days={gap_days} -> period={fetch_period}"
                )
        else:
            is_backfill = requested_days > 5
            fetch_period = BACKFILL_PERIOD if is_backfill else INCREMENTAL_PERIOD

        yahoo_rows, yahoo_latest = _fetch_yahoo_history(
            price_symbol,
            currency,
            market=market,
            days=requested_days,
            period=fetch_period,
        )
        rows_by_date: Dict[str, Dict[str, Any]] = {
            row["trade_date"]: row for row in yahoo_rows
        }
        latest_record = yahoo_latest

        # สำหรับตลาด US ใช้ Finnhub Quote เป็นตัวสำรองเฉพาะกรณีที่ Yahoo ยังไม่มีแท่งราคาปิดของวันนั้น
        # ห้ามเขียนทับแท่งราคาปิดทางการจาก Yahoo Finance (ซึ่งมี OHLCV และ Volume ครบถ้วนกว่า)
        if market == "US" and FINNHUB_API_KEY:
            finnhub_record = _fetch_finnhub_quote(news_symbol, currency)
            if finnhub_record and finnhub_record["trade_date"] not in rows_by_date:
                fh_db_row = {k: v for k, v in finnhub_record.items() if k != "change_pct"}
                rows_by_date[fh_db_row["trade_date"]] = fh_db_row
                if (
                    latest_record is None
                    or finnhub_record["trade_date"] > latest_record["trade_date"]
                ):
                    latest_record = finnhub_record

        if not rows_by_date:
            print(f"  [WARN] ไม่พบข้อมูลราคาปิดที่ตลาดปิดแล้วสำหรับ {symbol} ({price_symbol}) — ข้ามไปหุ้นตัวถัดไป")
            return None

        all_sorted_dates = sorted(rows_by_date.keys())
        ordered_dates = all_sorted_dates if is_backfill else all_sorted_dates[-5:]
        payload_rows = [
            {
                "ticker_id": ticker_id,
                **rows_by_date[trade_date],
            }
            for trade_date in ordered_dates
        ]

        supabase.table("stock_prices").upsert(
            payload_rows, on_conflict="ticker_id,trade_date"
        ).execute()

        print(f"  [OK] {price_symbol}: upserted {len(payload_rows)} rows (period={fetch_period})")

        # ซิงก์ current_price, change_pct และ updated_at ลง watchlist_tickers ให้ตรงกับ stock_prices ล่าสุด
        synced_latest = _sync_watchlist_ticker_price(ticker_id, symbol, latest_record)
        return synced_latest or latest_record
    except Exception as e:
        print(f"  [WARN] ดึงหรือบันทึกราคาหุ้น {symbol} ({price_symbol}) ไม่สำเร็จ: {e}")
        return None
    finally:
        # หน่วงเวลา 0.4 วินาทีต่อหุ้นเพื่อป้องกัน Rate Limit ของแหล่งข้อมูลราคา
        time.sleep(0.4)


def _sync_watchlist_ticker_price(
    ticker_id: Any,
    symbol: str,
    fallback_record: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """
    อ่านราคาปิด 2 วันทำการล่าสุดจาก stock_prices เพื่อคำนวณ (latest_close - prev_close) / prev_close * 100
    แล้วอัปเดต current_price, change_pct และ updated_at ลง watchlist_tickers ให้ตรงกัน 100%
    """
    try:
        res = (
            supabase.table("stock_prices")
            .select("trade_date, currency, close_price, data_source")
            .eq("ticker_id", ticker_id)
            .gt("close_price", 0)
            .order("trade_date", desc=True)
            .limit(2)
            .execute()
        )
        rows = res.data or []
        if not rows:
            return fallback_record

        latest_close = _safe_float(rows[0].get("close_price"))
        if latest_close is None or latest_close <= 0:
            return fallback_record

        latest_close = round(latest_close, 4)
        change_pct: Optional[float] = None
        if len(rows) >= 2:
            prev_close = _safe_float(rows[1].get("close_price"))
            if prev_close is not None and prev_close > 0:
                change_pct = round(((latest_close - prev_close) / prev_close) * 100.0, 2)

        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            supabase.table("watchlist_tickers").update({
                "current_price": latest_close,
                "change_pct": change_pct,
                "updated_at": now_iso,
            }).eq("id", ticker_id).execute()
        except Exception as col_err:
            print(
                f"  [WARN] อัปเดต current_price/change_pct ใน watchlist_tickers ไม่สำเร็จ ({symbol}): {col_err}"
            )
            try:
                supabase.table("watchlist_tickers").update({
                    "updated_at": now_iso,
                }).eq("id", ticker_id).execute()
            except Exception as ts_err:
                print(f"  [WARN] อัปเดต updated_at ใน watchlist_tickers ไม่สำเร็จ ({symbol}): {ts_err}")

        merged = dict(fallback_record) if fallback_record else {}
        merged.update({
            "trade_date": rows[0]["trade_date"],
            "currency": rows[0].get("currency") or merged.get("currency"),
            "close_price": latest_close,
            "change_pct": change_pct,
            "data_source": rows[0].get("data_source") or merged.get("data_source") or "yahoo_finance",
        })
        return merged
    except Exception as e:
        print(f"  [WARN] ซิงก์ราคาล่าสุดลง watchlist_tickers ไม่สำเร็จ ({symbol}): {e}")
        return fallback_record


def get_latest_price_with_change(
    ticker_id: str, latest_price: Optional[Dict[str, Any]]
) -> Optional[Dict[str, Any]]:
    # หากมีราคาปิดและ % เปลี่ยนแปลงครบแล้วให้คืนค่าทันที
    if (
        latest_price
        and latest_price.get("close_price") is not None
        and latest_price.get("change_pct") is not None
    ):
        return latest_price

    # ดึงราคาปิด 2 วันทำการล่าสุดจาก stock_prices (รองรับรอบ weekly หรือกรณีข้อมูลวันก่อนหน้า)
    try:
        res = (
            supabase.table("stock_prices")
            .select("trade_date, currency, close_price")
            .eq("ticker_id", ticker_id)
            .order("trade_date", desc=True)
            .limit(2)
            .execute()
        )
        rows = res.data or []
        if not rows:
            return latest_price

        current_close = float(rows[0]["close_price"])
        change_pct = None
        if len(rows) >= 2:
            prev_close = float(rows[1]["close_price"])
            if prev_close > 0:
                change_pct = round(((current_close - prev_close) / prev_close) * 100, 2)

        merged = dict(latest_price) if latest_price else {
            "trade_date": rows[0]["trade_date"],
            "currency": rows[0]["currency"],
            "close_price": current_close,
        }
        if merged.get("close_price") is None:
            merged["close_price"] = current_close
        merged["change_pct"] = change_pct
        return merged
    except Exception:
        return latest_price


def _fetch_yahoo_history(
    price_symbol: str,
    currency: str,
    market: str = "SET",
    days: int = 5,
    period: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], Optional[Dict[str, Any]]]:
    try:
        resolved_period = period or (BACKFILL_PERIOD if days > 5 else INCREMENTAL_PERIOD)
        # ใช้ auto_adjust=False เพื่อดึงราคาปิดจริง (Close) ที่ตรงกับหน้า Yahoo Finance
        hist = yf.Ticker(price_symbol).history(
            period=resolved_period,
            interval="1d",
            auto_adjust=False,
        )
        hist = _normalize_ohlcv_dataframe(hist)
        if hist is None or hist.empty or "Close" not in hist.columns:
            return [], None

        # dropna แยกรายหุ้นก่อนดึงแท่งล่าสุดและแท่งก่อนหน้า ป้องกัน NaN จากวันหยุดต่างตลาด
        hist = hist.dropna(subset=["Close"])
        if hist.empty:
            return [], None

        now_utc = datetime.now(timezone.utc)
        rows_by_date: Dict[str, Dict[str, Any]] = {}
        for idx, row in hist.iterrows():
            close_p = _safe_float(row.get("Close"))
            if close_p is None or close_p <= 0:
                continue

            trade_date = idx.strftime("%Y-%m-%d")
            # ป้องกันไม่ให้แท่งราคาระหว่างวันที่ตลาดยังไม่ปิดถูกบันทึกทับเป็นราคาปิด
            if _is_unclosed_intraday_bar(trade_date, market, now_utc=now_utc):
                print(
                    f"  [Intraday Guard] ข้ามแท่งราคา {price_symbol} วันที่ {trade_date} (ตลาด {market} ยังไม่ปิด)"
                )
                continue

            open_p = _safe_float(row.get("Open"))
            high_p = _safe_float(row.get("High"))
            low_p = _safe_float(row.get("Low"))
            volume_val = _safe_int(row.get("Volume"), 0)

            rows_by_date[trade_date] = {
                "trade_date": trade_date,
                "currency": currency,
                "open_price": round(open_p, 4) if open_p is not None and open_p > 0 else None,
                "high_price": round(high_p, 4) if high_p is not None and high_p > 0 else None,
                "low_price": round(low_p, 4) if low_p is not None and low_p > 0 else None,
                "close_price": round(close_p, 4),
                "volume": volume_val,
                "data_source": "yahoo_finance",
            }

        ordered_rows = [rows_by_date[d] for d in sorted(rows_by_date.keys())]
        if resolved_period == INCREMENTAL_PERIOD:
            ordered_rows = ordered_rows[-5:]
        if not ordered_rows:
            return [], None

        latest_record = dict(ordered_rows[-1])
        change_pct = None
        if len(ordered_rows) >= 2:
            prev_close = ordered_rows[-2]["close_price"]
            if prev_close and prev_close > 0:
                change_pct = round(
                    ((latest_record["close_price"] - prev_close) / prev_close) * 100, 2
                )
        latest_record["change_pct"] = change_pct

        return ordered_rows, latest_record
    except Exception as e:
        print(f"  [WARN] [Price-Yahoo Error] {price_symbol}: {e}")
        return [], None


def _fetch_finnhub_quote(symbol: str, currency: str) -> Optional[Dict[str, Any]]:
    try:
        resp = requests.get(
            "https://finnhub.io/api/v1/quote",
            params={"symbol": symbol, "token": FINNHUB_API_KEY},
            timeout=10,
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        close_p = _safe_float(data.get("c"))
        ts = data.get("t")
        if close_p is None or close_p <= 0 or not ts:
            return None

        # แปลง timestamp เป็นวันทำการฝั่งสหรัฐฯ (America/New_York) เพื่อไม่ให้ข้ามวันเมื่อเลย 00:00 UTC
        us_tz = _get_market_tz("US")
        trade_date = datetime.fromtimestamp(ts, tz=us_tz).strftime("%Y-%m-%d")
        if _is_unclosed_intraday_bar(trade_date, "US"):
            print(
                f"  [Intraday Guard] ข้าม Finnhub quote {symbol} วันที่ {trade_date} (ตลาด US ยังไม่ปิด)"
            )
            return None

        change_pct = None
        dp_val = _safe_float(data.get("dp"))
        pc_val = _safe_float(data.get("pc"))
        if dp_val is not None:
            change_pct = round(dp_val, 2)
        elif pc_val is not None and pc_val > 0:
            change_pct = round(((close_p - pc_val) / pc_val) * 100, 2)

        open_p = _safe_float(data.get("o"))
        high_p = _safe_float(data.get("h"))
        low_p = _safe_float(data.get("l"))

        return {
            "trade_date": trade_date,
            "currency": currency,
            "open_price": round(open_p, 4) if open_p is not None and open_p > 0 else None,
            "high_price": round(high_p, 4) if high_p is not None and high_p > 0 else None,
            "low_price": round(low_p, 4) if low_p is not None and low_p > 0 else None,
            "close_price": round(close_p, 4),
            "change_pct": change_pct,
            "volume": 0,
            "data_source": "finnhub_quote",
        }
    except Exception as e:
        print(f"  [Price-Finnhub Error] {symbol}: {e}")
        return None


# ==============================================================================
# 4.5 อัปเดตอัตราแลกเปลี่ยน (FX) และเรียก RPC recalculate_stock_portfolio(false)
# ==============================================================================
def _extract_yahoo_fx_close(symbol: str) -> Optional[float]:
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=5d&interval=1d"
    resp = requests.get(url, headers=HEADERS, timeout=15)
    resp.raise_for_status()
    payload = resp.json()
    result = (payload.get("chart") or {}).get("result") or []
    if not result:
        return None
    meta = result[0].get("meta") or {}
    market_price = _safe_float(meta.get("regularMarketPrice"))
    if market_price is not None and market_price > 0:
        return market_price
    quotes = ((result[0].get("indicators") or {}).get("quote") or [{}])[0]
    closes = [
        val
        for val in (_safe_float(c) for c in (quotes.get("close") or []))
        if val is not None and val > 0
    ]
    return closes[-1] if closes else None


def fetch_fx_rates() -> Tuple[Optional[float], Optional[float], Optional[str]]:
    """ดึงอัตราแลกเปลี่ยน USD/THB และ HKD/THB ล่าสุดพร้อม Fallback 3 แหล่ง"""
    try:
        resp = requests.get("https://open.er-api.com/v6/latest/USD", timeout=15)
        resp.raise_for_status()
        rates = (resp.json() or {}).get("rates") or {}
        usd_thb = _safe_float(rates.get("THB"))
        usd_hkd = _safe_float(rates.get("HKD"))
        if usd_thb and usd_thb > 0 and usd_hkd and usd_hkd > 0:
            return round(usd_thb, 4), round(usd_thb / usd_hkd, 4), "OPEN_ER_API"
    except Exception as e:
        print(f"  [FX] Open ER-API ดึงเรทไม่สำเร็จ: {e}")

    try:
        resp = requests.get(
            "https://api.frankfurter.app/latest?from=USD&to=THB,HKD",
            timeout=15,
        )
        resp.raise_for_status()
        rates = (resp.json() or {}).get("rates") or {}
        usd_thb = _safe_float(rates.get("THB"))
        usd_hkd = _safe_float(rates.get("HKD"))
        if usd_thb and usd_thb > 0 and usd_hkd and usd_hkd > 0:
            return round(usd_thb, 4), round(usd_thb / usd_hkd, 4), "FRANKFURTER_ECB"
    except Exception as e:
        print(f"  [FX] Frankfurter ดึงเรทไม่สำเร็จ: {e}")

    try:
        usd_thb = _extract_yahoo_fx_close("THB=X")
        hkd_thb = _extract_yahoo_fx_close("HKDTHB=X")
        if usd_thb and usd_thb > 0 and hkd_thb and hkd_thb > 0:
            return round(usd_thb, 4), round(hkd_thb, 4), "YAHOO_CHART"
    except Exception as e:
        print(f"  [FX] Yahoo Chart ดึงเรทไม่สำเร็จ: {e}")

    print("  [FX] ไม่สามารถดึงอัตราแลกเปลี่ยนได้ในรอบนี้ — ใช้ค่าเดิมใน portfolio_summary")
    return None, None, None


def sync_fx_and_recalculate_portfolio() -> None:
    """
    อัปเดตอัตราแลกเปลี่ยน (fx_usd_thb, fx_hkd_thb) ลง portfolio_summary & stock_cash_balances
    แล้วเรียก RPC recalculate_stock_portfolio(false) เพื่อให้มูลค่าพอร์ตรวมอัปเดตทันทีหลังดึงราคาปิด
    """
    print("\n>>> ซิงก์อัตราแลกเปลี่ยน (FX) และคำนวณมูลค่าพอร์ตรวมใหม่...")
    fx_usd_thb, fx_hkd_thb, fx_source = fetch_fx_rates()
    now_iso = datetime.now(timezone.utc).isoformat()

    if fx_usd_thb and fx_usd_thb > 0 and fx_hkd_thb and fx_hkd_thb > 0:
        print(
            f"  [FX] อัปเดตเรทล่าสุด ({fx_source}): "
            f"USD/THB = {fx_usd_thb:.4f}, HKD/THB = {fx_hkd_thb:.4f}"
        )
        try:
            supabase.table("portfolio_summary").update({
                "fx_usd_thb": fx_usd_thb,
                "fx_hkd_thb": fx_hkd_thb,
                "updated_at": now_iso,
            }).eq("id", "main").execute()
        except Exception as e:
            print(f"  [FX] อัปเดต portfolio_summary ไม่สำเร็จ: {e}")

        for currency_code, rate_val in (("USD", fx_usd_thb), ("HKD", fx_hkd_thb)):
            try:
                supabase.table("stock_cash_balances").update({
                    "fx_rate_thb": rate_val,
                    "updated_at": now_iso,
                }).eq("currency", currency_code).execute()
            except Exception as e:
                print(f"  [FX] อัปเดต stock_cash_balances ({currency_code}) ไม่สำเร็จ: {e}")

    try:
        res = supabase.rpc("recalculate_stock_portfolio", {"p_dry_run": False}).execute()
        print(f"  [STOCK_RPC] recalculate_stock_portfolio(false) สำเร็จ: {res.data}")
    except Exception as e:
        print(f"  [STOCK_RPC] เรียก recalculate_stock_portfolio(false) ไม่สำเร็จ: {e}")


# ==============================================================================
# 5. Data Adapters: ดึงข่าวสาร (Google News RSS + Finnhub US News)
# ==============================================================================
def fetch_and_save_news(ticker: Dict[str, Any], enabled_sources: set) -> List[Dict[str, Any]]:
    ticker_id = ticker["id"]
    market = ticker["market"]
    news_symbol = ticker["news_symbol"]
    is_dr = ticker["is_dr"]
    time_window = "when:7d" if BRIEFING_TYPE == "weekly" else "when:2d"

    collected_articles = []

    # 1) Google News RSS
    if "google_news_rss" in enabled_sources:
        gn_items = _fetch_google_news(ticker, time_window)
        collected_articles.extend(gn_items)

    # 2) Finnhub Company News (เฉพาะหุ้น US และหุ้น DR ที่อ้างอิงหุ้นแม่ฝั่ง US)
    is_us_underlying = (market == "US") or (is_dr and not news_symbol.endswith(".HK") and not news_symbol.endswith(".T"))
    if "finnhub_free" in enabled_sources and is_us_underlying and FINNHUB_API_KEY:
        fh_items = _fetch_finnhub_news(news_symbol)
        collected_articles.extend(fh_items)

    # บันทึกลง raw_news_articles (ข้าม URL ที่ซ้ำอัตโนมัติ)
    for art in collected_articles:
        try:
            supabase.table("raw_news_articles").upsert(
                {
                    "ticker_id": ticker_id,
                    "source_key": art["source_key"],
                    "title": art["title"],
                    "url": art["url"],
                    "snippet": art.get("snippet", ""),
                    "published_at": art["published_at"],
                },
                on_conflict="url",
                ignore_duplicates=True,
            ).execute()
        except Exception:
            pass

    # ดึงข่าวล่าสุดในรอบเพื่อส่งให้ Gemini วิเคราะห์
    days_back = 7 if BRIEFING_TYPE == "weekly" else 2
    cutoff_iso = (datetime.now(timezone.utc) - timedelta(days=days_back)).isoformat()
    recent_res = (
        supabase.table("raw_news_articles")
        .select("id, source_key, title, url, snippet, published_at")
        .eq("ticker_id", ticker_id)
        .gte("published_at", cutoff_iso)
        .order("published_at", desc=True)
        .limit(12)
        .execute()
    )
    return recent_res.data


def _fetch_google_news(ticker: Dict[str, Any], time_window: str) -> List[Dict[str, Any]]:
    market = ticker["market"]
    is_dr = ticker["is_dr"]
    news_symbol = ticker["news_symbol"]
    base_query = ticker.get("search_keywords") or f'"{news_symbol}"'

    # กำหนดภาษาและภูมิภาคตามตลาดของหุ้นแม่
    if market in ("SET", "mai") and not is_dr:
        hl, gl, ceid = ("th", "TH", "TH:th")
        query = f"({base_query}) หุ้น {time_window}"
    elif market == "TSE" or news_symbol.endswith(".T"):
        hl, gl, ceid = ("ja", "JP", "JP:ja")
        query = f"({base_query}) {time_window}"
    elif market == "HK" or news_symbol.endswith(".HK"):
        hl, gl, ceid = ("en", "HK", "HK:en")
        query = f"({base_query}) {time_window}"
    else:
        hl, gl, ceid = ("en-US", "US", "US:en")
        query = f"({base_query}) stock {time_window}"

    url = f"https://news.google.com/rss/search?q={urllib.parse.quote(query)}&hl={hl}&gl={gl}&ceid={ceid}"
    articles = []
    try:
        resp = requests.get(url, headers=HEADERS, timeout=10)
        feed = feedparser.parse(resp.content)
        for entry in feed.entries[:8]:
            pub_struct = entry.get("published_parsed")
            pub_dt = (
                datetime(*pub_struct[:6], tzinfo=timezone.utc)
                if pub_struct
                else datetime.now(timezone.utc)
            )
            articles.append({
                "source_key": "google_news_rss",
                "title": entry.get("title", "").strip(),
                "url": entry.get("link", "").strip(),
                "snippet": entry.get("summary", "")[:500],
                "published_at": pub_dt.isoformat(),
            })
    except Exception as e:
        print(f"  [Google RSS Error] {ticker['symbol']}: {e}")
    return articles


def _fetch_finnhub_news(symbol: str) -> List[Dict[str, Any]]:
    days_back = 7 if BRIEFING_TYPE == "weekly" else 2
    to_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    from_date = (datetime.now(timezone.utc) - timedelta(days=days_back)).strftime("%Y-%m-%d")
    articles = []
    try:
        resp = requests.get(
            "https://finnhub.io/api/v1/company-news",
            params={"symbol": symbol, "from": from_date, "to": to_date, "token": FINNHUB_API_KEY},
            timeout=10,
        )
        if resp.status_code != 200:
            return []
        for item in resp.json()[:8]:
            if not item.get("url") or not item.get("headline"):
                continue
            pub_dt = datetime.fromtimestamp(item["datetime"], tz=timezone.utc)
            articles.append({
                "source_key": "finnhub_free",
                "title": f"{item['headline']} ({item.get('source', 'Finnhub')})",
                "url": item["url"],
                "snippet": item.get("summary", "")[:500],
                "published_at": pub_dt.isoformat(),
            })
    except Exception as e:
        print(f"  [Finnhub News Error] {symbol}: {e}")
    return articles


# ==============================================================================
# 6. AI Summarizer: สรุปข่าวด้วย Gemini API (Guardrails + Retry + Fallback)
# ==============================================================================
SYSTEM_INSTRUCTION = """คุณคือนักวิเคราะห์การลงทุนอาวุโสที่สรุปข่าวหุ้นรอบโลกเป็นภาษาไทยให้เจ้าของพอร์ตอ่าน
กฎเหล็กที่ต้องปฏิบัติตามอย่างเคร่งครัด:
1. ห้ามคิดหรือคำนวณตัวเลขขึ้นมาเองเด็ดขาด (Zero Hallucination): ตัวเลขราคา, % การเปลี่ยนแปลง, ต้นทุน (Cost) และราคาเป้าหมาย (Target) ต้องอ้างอิงเฉพาะตัวเลขที่ปรากฏในข้อมูลพอร์ตหรือเนื้อหาข่าวที่ส่งให้เท่านั้น
2. คัดกรองเฉพาะข่าวที่เกี่ยวข้องกับบริษัทนี้โดยตรง หากข่าวที่ส่งมาเป็นข่าวตลาดรวมที่ไม่เกี่ยวกับบริษัทนี้ หรือไม่มีข่าวใหม่ที่มีนัยสำคัญ ให้ตั้งค่า has_major_news = false และตั้ง headline_th = "ไม่มีข่าวสำคัญ"
3. ทุกประเด็นใน key_developments ต้องผูก source_url ที่ตรงกับรายการข่าวต้นฉบับที่ส่งให้เท่านั้น ห้ามสร้าง URL เอง
4. หากข่าวต้นฉบับเป็นภาษาญี่ปุ่น จีน หรืออังกฤษ ให้แปลและสรุปเป็นภาษาไทยที่เข้าใจง่าย กระชับ เป็นกลาง และเป็นมืออาชีพ
5. ห้ามให้คำแนะนำชี้นำให้ซื้อหรือขาย ให้เขียนในลักษณะข้อสังเกตเชิงข้อมูลเทียบกับต้นทุนและราคาเป้าหมายในพอร์ตเท่านั้น"""


def summarize_with_gemini(
    ticker: Dict[str, Any],
    latest_price: Optional[Dict[str, Any]],
    articles: List[Dict[str, Any]],
) -> tuple[Dict[str, Any], str]:
    # กรณีไม่มีข่าวเลย ไม่ต้องเปลืองโควตาเรียก Gemini API
    if not articles:
        return {
            "has_major_news": False,
            "headline_th": "ไม่มีข่าวสำคัญ",
            "key_developments": [],
            "analyst_view_th": "ไม่มีข้อมูลความเห็นนักวิเคราะห์ในรอบข่าวนี้",
            "portfolio_action_note_th": "ไม่มีข่าวใหม่ที่มีนัยสำคัญต่อสถานะพอร์ตปัจจุบัน",
            "bull_case_th": "-",
            "bear_case_th": "-",
            "sentiment": "Neutral",
        }, "rule_based_no_news"

    price_info = (
        f"ราคาล่าสุด: {latest_price['close_price']} {ticker['currency']} (ณ วันที่ {latest_price['trade_date']})"
        if latest_price
        else "ไม่มีข้อมูลราคาล่าสุด"
    )

    target_parts = []
    if ticker.get("target_upside"):
        target_parts.append(f"Target Upside {ticker['target_upside']} {ticker['currency']}")
    if ticker.get("target_downside"):
        target_parts.append(f"Target Downside {ticker['target_downside']} {ticker['currency']}")
    target_text = ", ".join(target_parts) if target_parts else "-"

    portfolio_info = (
        f"จำนวนถือครอง: {ticker['holding_amount']} หุ้น | "
        f"ต้นทุนเฉลี่ย (Cost): {ticker['avg_cost']} {ticker['currency']} | "
        f"เป้าหมายราคา: {target_text} | "
        f"สถานะ: {ticker.get('portfolio_status') or '-'}"
    )

    news_text_lines = []
    for idx, art in enumerate(articles, 1):
        news_text_lines.append(
            f"[{idx}] หัวข้อ: {art['title']}\n    URL: {art['url']}\n    เนื้อหาย่อ: {art.get('snippet', '')}"
        )

    user_prompt = f"""สรุปข้อมูลหุ้นต่อไปนี้สำหรับรอบรายงานแบบ {BRIEFING_TYPE}:
- บริษัท: {ticker.get('company_name') or ticker['symbol']} (รหัส: {ticker['symbol']}, ตลาด: {ticker['market']})
- ข้อมูลราคา: {price_info}
- ข้อมูลพอร์ตส่วนตัว: {portfolio_info}

รายการข่าวต้นฉบับ:
{chr(10).join(news_text_lines)}
"""

    models_to_try = [PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL]
    last_error = None

    for model_name in models_to_try:
        for attempt in range(2):  # Retry สูงสุด 2 ครั้งต่อโมเดล
            try:
                response = gemini_client.models.generate_content(
                    model=model_name,
                    contents=user_prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_INSTRUCTION,
                        response_mime_type="application/json",
                        response_schema=StockBriefingSchema,
                        temperature=0.1,
                    ),
                )
                parsed = json.loads(response.text)
                return parsed, model_name
            except Exception as e:
                last_error = e
                print(f"  [Gemini Retry] {ticker['symbol']} ({model_name} attempt {attempt+1}): {e}")
                time.sleep(3 * (attempt + 1))

    raise RuntimeError(f"Gemini failed for {ticker['symbol']}: {last_error}")


# ==============================================================================
# 6.5 ส่งสรุปข่าวและราคาผ่าน LINE Messaging API
# ==============================================================================
def _split_line_messages(text: str, max_len: int = 4500) -> List[str]:
    if len(text) <= max_len:
        return [text]

    chunks: List[str] = []
    current_lines: List[str] = []
    current_len = 0

    for line in text.splitlines():
        line_len = len(line) + 1
        if current_len + line_len > max_len and current_lines:
            chunks.append("\n".join(current_lines))
            current_lines = [line]
            current_len = line_len
        else:
            current_lines.append(line)
            current_len += line_len

    if current_lines:
        chunks.append("\n".join(current_lines))

    return chunks[:5]  # LINE Push API ส่งได้สูงสุด 5 ข้อความต่อ 1 Request


def _format_price_summary(item: Dict[str, Any]) -> str:
    close_price = item.get("close_price")
    if close_price is None:
        return "ไม่มีข้อมูลราคา"

    currency = item.get("currency", "")
    change_pct = item.get("change_pct")
    if change_pct is None:
        return f"ปิด {close_price} {currency}".strip()
    if change_pct > 0:
        return f"ปิด {close_price} {currency} (📈 +{change_pct:.2f}%)"
    if change_pct < 0:
        return f"ปิด {close_price} {currency} (📉 {change_pct:.2f}%)"
    return f"ปิด {close_price} {currency} (0.00%)"


def send_line_briefing(
    market_group: str,
    briefing_type: str,
    briefing_date_str: str,
    results: List[Dict[str, Any]],
) -> None:
    if not LINE_CHANNEL_ACCESS_TOKEN or not LINE_USER_ID:
        print("\n[LINE Skip] ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN หรือ LINE_USER_ID")
        return

    if not results:
        print("\n[LINE Skip] ไม่มีข้อมูลสรุปสำหรับส่งแจ้งเตือน")
        return

    report_label = "สรุปรายสัปดาห์" if briefing_type == "weekly" else "สรุปประจำวัน"
    major_items = [r for r in results if r.get("has_major_news")]
    quiet_items = [r for r in results if not r.get("has_major_news")]

    sentiment_map = {
        "Bullish": "🟢 บวก",
        "Bearish": "🔴 ลบ",
        "Neutral": "⚪ กลาง",
    }

    lines: List[str] = [
        f"📊 AI Stock Briefing ({report_label})",
        f"ตลาด: {market_group} | วันที่: {briefing_date_str}",
        f"ประมวลผล {len(results)} ตัว | ข่าวสำคัญ {len(major_items)} ตัว",
        "━━━━━━━━━━━━━━━━━━",
    ]

    if major_items:
        for item in major_items:
            badge = sentiment_map.get(item.get("sentiment", "Neutral"), "⚪ กลาง")
            price_text = _format_price_summary(item)
            lines.append(f"\n📌 {item['symbol']} ({item['market']}) {badge} | {price_text}")
            lines.append(f"• {item['headline_th']}")

            devs = item.get("key_developments") or []
            for dev in devs[:2]:
                point = dev.get("point_th", "").strip()
                if point:
                    lines.append(f"  - {point}")

            note = (item.get("portfolio_action_note_th") or "").strip()
            if note and note != "ไม่มีข่าวใหม่ที่มีนัยสำคัญต่อสถานะพอร์ตปัจจุบัน":
                lines.append(f"  💡 พอร์ต: {note}")
    else:
        lines.append("\n✅ รอบนี้ไม่มีข่าวสำคัญที่มีนัยสำคัญต่อหุ้นในพอร์ต")

    if quiet_items:
        lines.append(f"\n💤 ไม่มีข่าวสำคัญ ({len(quiet_items)} ตัว):")
        for item in quiet_items:
            price_text = _format_price_summary(item)
            lines.append(f"• {item['symbol']} ({item['market']}): {price_text}")

    if DASHBOARD_URL:
        lines.append(f"\n🔗 ดูกราฟและรายละเอียดทั้งหมด:\n{DASHBOARD_URL}")

    full_message = "\n".join(lines)
    message_chunks = _split_line_messages(full_message)

    try:
        resp = requests.post(
            "https://api.line.me/v2/bot/message/push",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {LINE_CHANNEL_ACCESS_TOKEN}",
            },
            json={
                "to": LINE_USER_ID,
                "messages": [{"type": "text", "text": chunk} for chunk in message_chunks],
            },
            timeout=15,
        )
        if 200 <= resp.status_code < 300:
            print(f"\n[LINE] ส่งแจ้งเตือนสำเร็จ ({len(message_chunks)} ข้อความ)")
        else:
            print(f"\n[LINE Error] HTTP {resp.status_code}: {resp.text}")
    except Exception as line_err:
        print(f"\n[LINE Exception] {line_err}")


# ==============================================================================
# 7. Main Pipeline Execution
# ==============================================================================
def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="AI Global Stock Briefing & Price Pipeline"
    )
    parser.add_argument(
        "--days",
        type=int,
        default=5,
        help="จำนวนวันทำการย้อนหลังที่ดึงราคาหุ้นลง stock_prices (ค่าเริ่มต้น: 5 สำหรับรายวัน, 120 สำหรับ Backfill)",
    )
    args = parser.parse_args()
    if args.days < 1:
        parser.error("--days must be at least 1")
    return args


def main(days: int = 5):
    now_bkk = datetime.now(TZ_BANGKOK)
    today_bkk_str = now_bkk.strftime("%Y-%m-%d")
    job_name = f"{BRIEFING_TYPE}_{MARKET_GROUP.lower()}"

    print(f"=== เริ่มรัน Pipeline: {job_name} | วันที่ {today_bkk_str} (เวลาไทย) | price_days={days} ===")
    log_id = start_pipeline_log(job_name, MARKET_GROUP)

    tickers_processed = 0
    total_news_fetched = 0
    briefings_created = 0
    briefing_results: List[Dict[str, Any]] = []
    errors = []

    try:
        target_markets = get_target_markets(MARKET_GROUP)

        # 1) ตรวจสอบวันหยุดรายตลาดตามวันทำการท้องถิ่นของแต่ละตลาด (เฉพาะรอบ daily ปกติ; หากสั่ง Backfill --days > 5 จะไม่ข้ามวันหยุด)
        active_markets = []
        now_utc = datetime.now(timezone.utc)
        for m in target_markets:
            market_date_str = _get_market_local_date_str(m, now_utc=now_utc)
            if BRIEFING_TYPE == "daily" and days <= 5 and is_market_holiday(m, market_date_str):
                print(f"  [Holiday Skip] ตลาด {m} หยุดทำการวันที่ {market_date_str}")
            else:
                active_markets.append(m)

        if not active_markets:
            finish_pipeline_log(log_id, "skipped_holiday", 0, 0, 0, "All target markets are on holiday")
            print("=== ข้ามการทำงานเนื่องจากเป็นวันหยุดของทุกตลาดเป้าหมาย ===")
            return

        # 2) โหลดสวิตช์แหล่งข่าวที่เปิดใช้งานจาก news_sources
        src_res = supabase.table("news_sources").select("source_key").eq("is_enabled", True).execute()
        enabled_sources = {row["source_key"] for row in src_res.data}

        # 3) โหลดรายชื่อหุ้นที่ Active ในตลาดเป้าหมาย
        tickers_res = (
            supabase.table("watchlist_tickers")
            .select("*")
            .eq("is_active", True)
            .in_("market", active_markets)
            .execute()
        )
        tickers = tickers_res.data
        print(f"พบหุ้นที่ต้องประมวลผลทั้งหมด {len(tickers)} ตัว ในตลาด {active_markets}")

        for ticker in tickers:
            symbol = ticker["symbol"]
            print(f"\n>>> กำลังประมวลผล: {symbol} ({ticker['market']})")
            try:
                # 3.0) ตรวจสอบและอัปเดตชื่อบริษัทให้ครบถ้วน
                resolve_and_save_company_name(ticker)

                # 3.1) ดึงราคาปิด (รอบ daily หรือเมื่อสั่ง Backfill ด้วย --days > 5)
                latest_price = None
                if BRIEFING_TYPE == "daily" or days > 5:
                    latest_price = fetch_and_save_price(ticker, days=days)
                    if latest_price:
                        chg_log = f" ({latest_price['change_pct']:+.2f}%)" if latest_price.get("change_pct") is not None else ""
                        print(f"  [Price] บันทึกราคา {latest_price['close_price']}{chg_log} ({latest_price['data_source']})")

                # 3.2) ดึงข่าวสาร
                articles = fetch_and_save_news(ticker, enabled_sources)
                total_news_fetched += len(articles)
                print(f"  [News] พบข่าวสำหรับวิเคราะห์ {len(articles)} รายการ")

                # 3.3) สรุปผลด้วย Gemini API
                summary_data, used_model = summarize_with_gemini(ticker, latest_price, articles)

                # จัดเตรียมรายการอ้างอิงรวม
                references = [
                    {"title": a["title"], "url": a["url"], "source": a["source_key"]}
                    for a in articles
                ]

                briefing_payload = {
                    "ticker_id": ticker["id"],
                    "briefing_type": BRIEFING_TYPE,
                    "briefing_date": today_bkk_str,
                    "has_major_news": summary_data["has_major_news"],
                    "headline_th": summary_data["headline_th"],
                    "key_developments_json": summary_data.get("key_developments", []),
                    "analyst_view_th": summary_data.get("analyst_view_th", ""),
                    "portfolio_action_note_th": summary_data.get("portfolio_action_note_th", ""),
                    "bull_case_th": summary_data.get("bull_case_th", "-"),
                    "bear_case_th": summary_data.get("bear_case_th", "-"),
                    "sentiment": summary_data.get("sentiment", "Neutral"),
                    "model_name": used_model,
                    "prompt_version": PROMPT_VERSION,
                    "references_json": references,
                }

                supabase.table("stock_briefings").upsert(
                    briefing_payload, on_conflict="ticker_id,briefing_type,briefing_date"
                ).execute()

                # อัปเดตสถานะข่าวว่าสรุปแล้ว
                if articles:
                    art_ids = [a["id"] for a in articles]
                    supabase.table("raw_news_articles").update({"is_summarized": True}).in_("id", art_ids).execute()

                price_summary = get_latest_price_with_change(ticker["id"], latest_price)
                briefing_results.append({
                    "symbol": symbol,
                    "company_name": ticker.get("company_name") or symbol,
                    "market": ticker["market"],
                    "currency": ticker["currency"],
                    "close_price": price_summary["close_price"] if price_summary else None,
                    "change_pct": price_summary.get("change_pct") if price_summary else None,
                    "has_major_news": summary_data["has_major_news"],
                    "headline_th": summary_data["headline_th"],
                    "key_developments": summary_data.get("key_developments", []),
                    "portfolio_action_note_th": summary_data.get("portfolio_action_note_th", ""),
                    "sentiment": summary_data.get("sentiment", "Neutral"),
                })

                briefings_created += 1
                tickers_processed += 1
                print(f"  [AI Briefing] สำเร็จ ({used_model}) -> {summary_data['headline_th']}")

                # หน่วงเวลา 2 วินาทีเพื่อป้องกัน Rate Limit ของ Gemini Free Tier (RPM)
                time.sleep(2)

            except Exception as ticker_err:
                err_msg = f"{symbol}: {ticker_err}"
                errors.append(err_msg)
                print(f"  [ERROR] {err_msg}")

        # ปิดท้ายด้วยการอัปเดต FX และเรียก RPC recalculate_stock_portfolio(false)
        # เพื่อให้ portfolio_summary อัปเดตตามราคาปิดล่าสุดทันทีไม่ค้างค่าเก่า
        if BRIEFING_TYPE == "daily" or days > 5:
            sync_fx_and_recalculate_portfolio()

        final_status = "success" if not errors else ("partial_success" if briefings_created > 0 else "failed")
        finish_pipeline_log(
            log_id,
            final_status,
            tickers_processed,
            total_news_fetched,
            briefings_created,
            "; ".join(errors) if errors else None,
        )

        # ส่งสรุปเข้า LINE Messaging API
        send_line_briefing(MARKET_GROUP, BRIEFING_TYPE, today_bkk_str, briefing_results)

        print(f"\n=== เสร็จสิ้น Pipeline: {final_status} | สรุปสำเร็จ {briefings_created}/{len(tickers)} ตัว ===")

        if final_status == "failed":
            sys.exit(1)  # แจ้ง GitHub Actions ว่า Workflow ล้มเหลวเพื่อส่งแจ้งเตือน

    except Exception as fatal_err:
        finish_pipeline_log(log_id, "failed", tickers_processed, total_news_fetched, briefings_created, str(fatal_err))
        print(f"\n=== FATAL ERROR: {fatal_err} ===")
        sys.exit(1)


if __name__ == "__main__":
    cli_args = parse_args()
    main(days=cli_args.days)