import os
from datetime import datetime, timedelta, timezone
import requests
from dotenv import load_dotenv
from supabase import create_client, Client

try:
    import yfinance as yf
except ImportError:
    yf = None

load_dotenv()

TH_TZ = timezone(timedelta(hours=7))
TODAY_TH = datetime.now(TH_TZ).date()

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.getenv("SUPABASE_KEY") or os.environ["SUPABASE_SERVICE_ROLE_KEY"]
SEC_API_KEY = os.getenv("SEC_API_KEY", "")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

FUND_PROJ_ID_MAP = {
    # เพิ่มรหัสกองทุน RMF / LTF ที่นี่ เช่น "K-USXNDQ-RMF": "M0xxx_25xx"
}


def fetch_thai_gold_bar_buy():
    url = "https://api.chnwt.dev/thai-gold-api/latest"
    try:
        resp = requests.get(url, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        buy_str = data["response"]["price"]["gold_bar"]["buy"]
        price_thb = float(str(buy_str).replace(",", "").strip())
        return price_thb, TODAY_TH.isoformat()
    except Exception as e:
        print(f"[GOLD_TH] ดึงราคาไม่สำเร็จ: {e}")
        return None


def fetch_bitkub_tickers():
    url = "https://api.bitkub.com/api/market/ticker"
    try:
        resp = requests.get(url, timeout=15)
        resp.raise_for_status()
        raw = resp.json()
        return {k: float(v["last"]) for k, v in raw.items() if "last" in v}
    except Exception as e:
        print(f"[BITKUB] ดึงราคาไม่สำเร็จ: {e}")
        return {}


def fetch_binance_tickers():
    url = "https://api.binance.com/api/v3/ticker/price"
    try:
        resp = requests.get(url, timeout=15)
        resp.raise_for_status()
        raw = resp.json()
        return {item["symbol"]: float(item["price"]) for item in raw}
    except Exception as e:
        print(f"[BINANCE] ดึงราคาไม่สำเร็จ: {e}")
        return {}


def fetch_sec_nav(proj_id: str, lookback_days: int = 7):
    if not SEC_API_KEY:
        print("[SEC_API] ยังไม่ได้ตั้งค่า SEC_API_KEY")
        return None

    headers = {"Ocp-Apim-Subscription-Key": SEC_API_KEY}
    for offset in range(lookback_days):
        target_date = (TODAY_TH - timedelta(days=offset)).isoformat()
        url = f"https://api.sec.or.th/FundDailyInfo/{proj_id}/dailynav/{target_date}"
        try:
            resp = requests.get(url, headers=headers, timeout=15)
            if resp.status_code == 200:
                data = resp.json()
                nav = data.get("last_val")
                if nav is not None:
                    return float(nav), target_date
            elif resp.status_code == 204:
                continue
        except Exception as e:
            print(f"[SEC_API] Error {proj_id} ({target_date}): {e}")
    return None


def _extract_yahoo_chart_close(symbol: str):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=5d&interval=1d"
    headers = {"User-Agent": "Mozilla/5.0"}
    resp = requests.get(url, headers=headers, timeout=15)
    resp.raise_for_status()
    payload = resp.json()
    result = (payload.get("chart") or {}).get("result") or []
    if not result:
        return None
    meta = result[0].get("meta") or {}
    market_price = meta.get("regularMarketPrice")
    if market_price is not None and float(market_price) > 0:
        return float(market_price)
    quotes = ((result[0].get("indicators") or {}).get("quote") or [{}])[0]
    closes = [float(c) for c in (quotes.get("close") or []) if c is not None and float(c) > 0]
    return closes[-1] if closes else None


def _extract_yfinance_last_price(symbol: str):
    """Extract latest valid price from yfinance for a ticker symbol."""
    if yf is None:
        return None

    ticker = yf.Ticker(symbol)

    # 1) Prefer fast_info for quick latest quote
    try:
        fast_info = getattr(ticker, "fast_info", None)
        if fast_info is not None:
            for key in (
                "lastPrice",
                "last_price",
                "regularMarketPrice",
                "previousClose",
                "previous_close",
            ):
                val = None
                try:
                    val = (
                        fast_info.get(key)
                        if hasattr(fast_info, "get")
                        else getattr(fast_info, key, None)
                    )
                except Exception:
                    val = None
                if val is not None:
                    fval = float(val)
                    if fval > 0:
                        return fval
    except Exception:
        pass

    # 2) Fallback to 5-day daily close history
    try:
        hist = ticker.history(period="5d", interval="1d")
        if hist is not None and not hist.empty and "Close" in hist.columns:
            closes = [
                float(v) for v in hist["Close"].dropna().tolist() if float(v) > 0
            ]
            if closes:
                return closes[-1]
    except Exception:
        pass

    return None


def fetch_world_gold_9999_usd_oz():
    """Fetch world 99.99% gold price (USD/oz) via yfinance: GC=F with fallback to XAUUSD=X."""
    for yahoo_sym in ("GC=F", "XAUUSD=X"):
        try:
            price_usd = _extract_yfinance_last_price(yahoo_sym)
            if price_usd is None:
                price_usd = _extract_yahoo_chart_close(yahoo_sym)

            if price_usd is not None and 1000 < price_usd < 15000:
                return round(float(price_usd), 4), yahoo_sym

            print(
                f"[GOLD_9999_OZ] ราคาจาก {yahoo_sym} ไม่อยู่ในช่วงสมเหตุสมผล "
                f"(1000 < price < 15000): {price_usd}"
            )
        except Exception as e:
            print(f"[GOLD_9999_OZ] ดึงราคา {yahoo_sym} ไม่สำเร็จ: {e}")

    return None, None


def get_fallback_fx_usd_thb_from_supabase():
    """Read-only fallback for fx_usd_thb from portfolio_summary if live FX providers fail."""
    try:
        res = (
            supabase.table("portfolio_summary")
            .select("fx_usd_thb")
            .eq("id", "main")
            .limit(1)
            .execute()
        )
        rows = res.data or []
        if rows and rows[0].get("fx_usd_thb") is not None:
            val = float(rows[0]["fx_usd_thb"])
            if val > 0:
                return val
    except Exception as e:
        print(f"[FX] อ่านค่าสำรอง fx_usd_thb จาก portfolio_summary ไม่สำเร็จ: {e}")
    return None


def upsert_world_gold_9999_price(fx_usd_thb):
    """Fetch world 99.99% gold (USD/oz), convert to THB/oz, and upsert GOLD_9999_OZ."""
    try:
        effective_fx = (
            float(fx_usd_thb)
            if fx_usd_thb is not None and float(fx_usd_thb) > 0
            else get_fallback_fx_usd_thb_from_supabase()
        )
        if not effective_fx or effective_fx <= 0:
            print("[GOLD_9999_OZ] ข้ามการอัปเดต เนื่องจากไม่มีค่า fx_usd_thb ที่ถูกต้อง")
            return

        gold_usd_oz, yahoo_sym = fetch_world_gold_9999_usd_oz()
        if gold_usd_oz is None:
            print("[GOLD_9999_OZ] ไม่สามารถดึงราคาทองโลก 99.99% ได้ในรอบนี้ — ข้ามการอัปเดต")
            return

        gold_9999_thb_per_oz = round(gold_usd_oz * effective_fx, 4)
        row = {
            "symbol": "GOLD_9999_OZ",
            "price_date": TODAY_TH.isoformat(),
            "price_thb": gold_9999_thb_per_oz,
            "source": "YFINANCE",
        }
        supabase.table("other_asset_prices").upsert(
            row, on_conflict="symbol,price_date"
        ).execute()
        print(
            f"[GOLD_9999_OZ] อัปเดตสำเร็จ ({yahoo_sym}): "
            f"${gold_usd_oz:,.4f} USD/oz × {effective_fx:.4f} = "
            f"{gold_9999_thb_per_oz:,.4f} THB/oz @ {row['price_date']}"
        )
    except Exception as e:
        print(f"[GOLD_9999_OZ] อัปเดตราคาทองโลก 99.99% ไม่สำเร็จ: {e}")


def fetch_fx_rates():
    """Fetch latest USD/THB and HKD/THB rates with multi-provider fallback."""
    # Provider 1: ExchangeRate-API Open Access (free, no key)
    try:
        resp = requests.get("https://open.er-api.com/v6/latest/USD", timeout=15)
        resp.raise_for_status()
        data = resp.json()
        rates = data.get("rates") or {}
        usd_thb = float(rates["THB"])
        usd_hkd = float(rates["HKD"])
        if usd_thb > 0 and usd_hkd > 0:
            hkd_thb = usd_thb / usd_hkd
            return round(usd_thb, 4), round(hkd_thb, 4), "OPEN_ER_API"
    except Exception as e:
        print(f"[FX] Open ER-API ดึงเรทไม่สำเร็จ: {e}")

    # Provider 2: Frankfurter (ECB daily rates, free, no key)
    try:
        resp = requests.get(
            "https://api.frankfurter.app/latest?from=USD&to=THB,HKD",
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        rates = data.get("rates") or {}
        usd_thb = float(rates["THB"])
        usd_hkd = float(rates["HKD"])
        if usd_thb > 0 and usd_hkd > 0:
            hkd_thb = usd_thb / usd_hkd
            return round(usd_thb, 4), round(hkd_thb, 4), "FRANKFURTER_ECB"
    except Exception as e:
        print(f"[FX] Frankfurter ดึงเรทไม่สำเร็จ: {e}")

    # Provider 3: Yahoo Finance Chart REST API (THB=X, HKDTHB=X)
    try:
        usd_thb = _extract_yahoo_chart_close("THB=X")
        hkd_thb = _extract_yahoo_chart_close("HKDTHB=X")
        if usd_thb and usd_thb > 0 and hkd_thb and hkd_thb > 0:
            return round(usd_thb, 4), round(hkd_thb, 4), "YAHOO_CHART"
    except Exception as e:
        print(f"[FX] Yahoo Chart ดึงเรทไม่สำเร็จ: {e}")

    print("[FX] ไม่สามารถดึงอัตราแลกเปลี่ยนจากทุกแหล่งได้ในรอบนี้ — ข้ามการอัปเดต FX")
    return None, None, None


def update_fx_in_supabase(fx_usd_thb, fx_hkd_thb, fx_source, usdt_thb: float = 0.0):
    """Update FX rates across portfolio_summary, stock_cash_balances, and other_cash_balances."""
    now_iso = datetime.now(timezone.utc).isoformat()

    if fx_usd_thb and fx_usd_thb > 0 and fx_hkd_thb and fx_hkd_thb > 0:
        print(
            f"[FX] อัตราแลกเปลี่ยนล่าสุด ({fx_source}): "
            f"USD/THB = {fx_usd_thb:.4f}, HKD/THB = {fx_hkd_thb:.4f}"
        )

        # 1) Update portfolio_summary (row id='main') — only FX columns + updated_at
        try:
            supabase.table("portfolio_summary").update({
                "fx_usd_thb": fx_usd_thb,
                "fx_hkd_thb": fx_hkd_thb,
                "updated_at": now_iso,
            }).eq("id", "main").execute()
            print("[FX] อัปเดต portfolio_summary (id='main') สำเร็จ")
        except Exception as e:
            print(f"[FX] อัปเดต portfolio_summary ไม่สำเร็จ: {e}")

        # 2) Update stock_cash_balances (USD & HKD) — never send generated column balance_thb
        for currency_code, rate_val in (("USD", fx_usd_thb), ("HKD", fx_hkd_thb)):
            try:
                supabase.table("stock_cash_balances").update({
                    "fx_rate_thb": rate_val,
                    "updated_at": now_iso,
                }).eq("currency", currency_code).execute()
                print(
                    f"[FX] อัปเดต stock_cash_balances ({currency_code}) "
                    f"fx_rate_thb = {rate_val:.4f} สำเร็จ"
                )
            except Exception as e:
                print(f"[FX] อัปเดต stock_cash_balances ({currency_code}) ไม่สำเร็จ: {e}")
    else:
        print("[FX] ข้ามการอัปเดต portfolio_summary และ stock_cash_balances (ไม่มีค่า FX ที่ถูกต้อง)")

    # 3) Update other_cash_balances (USD) — never send generated column balance_thb
    if fx_usd_thb and fx_usd_thb > 0:
        try:
            supabase.table("other_cash_balances").update({
                "fx_rate_thb": fx_usd_thb,
                "updated_at": now_iso,
            }).eq("currency", "USD").execute()
            print(
                f"[FX] อัปเดต other_cash_balances (USD) "
                f"fx_rate_thb = {fx_usd_thb:.4f} ({fx_source or 'FX_USD_THB'}) สำเร็จ"
            )
        except Exception as e:
            print(f"[FX] อัปเดต other_cash_balances (USD) ไม่สำเร็จ: {e}")
    else:
        print("[FX] ข้ามการอัปเดต other_cash_balances (USD) เนื่องจากไม่มีค่า fx_usd_thb ที่ถูกต้อง")

    # 4) Update other_cash_balances (USDT) — prefer live Bitkub THB_USDT, fallback to fx_usd_thb
    usdt_rate = round(float(usdt_thb), 4) if usdt_thb and usdt_thb > 0 else fx_usd_thb
    usdt_source = "BITKUB_THB_USDT" if (usdt_thb and usdt_thb > 0) else (fx_source or "FX_USD_THB")
    if usdt_rate and usdt_rate > 0:
        try:
            supabase.table("other_cash_balances").update({
                "fx_rate_thb": usdt_rate,
                "updated_at": now_iso,
            }).eq("currency", "USDT").execute()
            print(
                f"[FX] อัปเดต other_cash_balances (USDT) "
                f"fx_rate_thb = {usdt_rate:.4f} ({usdt_source}) สำเร็จ"
            )
        except Exception as e:
            print(f"[FX] อัปเดต other_cash_balances (USDT) ไม่สำเร็จ: {e}")
    else:
        print("[FX] ข้ามการอัปเดต other_cash_balances (USDT) เนื่องจากไม่มีค่าเรทที่ถูกต้อง")


def recalculate_stock_portfolio():
    """Trigger Supabase RPC recalculate_stock_portfolio(p_dry_run => false)."""
    try:
        res = supabase.rpc("recalculate_stock_portfolio", {"p_dry_run": False}).execute()
        print(f"[STOCK_RPC] recalculate_stock_portfolio(false) สำเร็จ: {res.data}")
    except Exception as e:
        print(f"[STOCK_RPC] เรียก recalculate_stock_portfolio ไม่สำเร็จ: {e}")


def main():
    # Step 1: Fetch latest FX (USD/THB, HKD/THB) first so GOLD_9999_OZ and cash balances use fresh rates
    fx_usd_thb, fx_hkd_thb, fx_source = fetch_fx_rates()

    res = (
        supabase.table("other_assets_master")
        .select("symbol, asset_class, amc_or_exchange")
        .eq("is_active", True)
        .execute()
    )
    assets = res.data or []
    usdt_thb = 0.0

    if not assets:
        print("ไม่พบสินทรัพย์ที่ is_active = true ใน other_assets_master")
    else:
        classes_needed = {a["asset_class"] for a in assets}
        needs_thai_gold_965 = any(
            a["asset_class"].strip().upper() == "GOLD_TH"
            and a["symbol"].strip().upper() != "GOLD_9999_OZ"
            for a in assets
        )
        bitkub_prices = fetch_bitkub_tickers() if "CRYPTO" in classes_needed else {}
        binance_prices = fetch_binance_tickers() if "CRYPTO" in classes_needed else {}
        usdt_thb = bitkub_prices.get("THB_USDT", 0.0)
        gold_result = fetch_thai_gold_bar_buy() if needs_thai_gold_965 else None

        rows_to_upsert = []

        for asset in assets:
            symbol = asset["symbol"].strip()
            asset_class = asset["asset_class"].strip().upper()
            exchange = (asset.get("amc_or_exchange") or "").strip().lower()

            if asset_class == "GOLD_TH":
                # GOLD_9999_OZ uses world gold price via yfinance (handled separately below)
                if symbol.upper() == "GOLD_9999_OZ":
                    continue
                if gold_result:
                    price_thb, price_date = gold_result
                    rows_to_upsert.append({
                        "symbol": symbol,
                        "price_date": price_date,
                        "price_thb": round(price_thb, 4),
                        "source": "GTA",
                    })

            elif asset_class == "CRYPTO":
                sym_upper = symbol.upper()
                price_thb = None
                source = None

                if "binance" in exchange:
                    if sym_upper == "USDT" and usdt_thb > 0:
                        price_thb = usdt_thb
                    else:
                        price_usdt = binance_prices.get(f"{sym_upper}USDT")
                        if price_usdt is not None and usdt_thb > 0:
                            price_thb = price_usdt * usdt_thb
                    source = "BINANCE"
                else:
                    bk_price = bitkub_prices.get(f"THB_{sym_upper}")
                    if bk_price is not None:
                        price_thb = bk_price
                        source = "BITKUB"
                    else:
                        price_usdt = binance_prices.get(f"{sym_upper}USDT")
                        if price_usdt is not None and usdt_thb > 0:
                            price_thb = price_usdt * usdt_thb
                            source = "BINANCE"

                if price_thb is not None:
                    rows_to_upsert.append({
                        "symbol": symbol,
                        "price_date": TODAY_TH.isoformat(),
                        "price_thb": round(price_thb, 6),
                        "source": source,
                    })
                else:
                    print(f"[CRYPTO] ไม่พบราคาสำหรับ {symbol} (exchange={exchange or 'auto'})")

            elif asset_class in ("RMF", "LTF"):
                proj_id = FUND_PROJ_ID_MAP.get(symbol)
                if not proj_id:
                    print(f"[{asset_class}] ข้าม {symbol} เนื่องจากยังไม่ได้ใส่ proj_id ใน FUND_PROJ_ID_MAP")
                    continue

                nav_result = fetch_sec_nav(proj_id)
                if nav_result:
                    nav_val, nav_date = nav_result
                    rows_to_upsert.append({
                        "symbol": symbol,
                        "price_date": nav_date,
                        "price_thb": round(nav_val, 4),
                        "source": "SEC_API",
                    })
                else:
                    print(f"[{asset_class}] ไม่พบ NAV ล่าสุดสำหรับ {symbol} ({proj_id})")

        if rows_to_upsert:
            supabase.table("other_asset_prices").upsert(
                rows_to_upsert, on_conflict="symbol,price_date"
            ).execute()
            print(f"อัปเดตราคาสำเร็จ {len(rows_to_upsert)} รายการ:")
            for r in rows_to_upsert:
                print(f"  - {r['symbol']} ({r['source']}): {r['price_thb']} THB @ {r['price_date']}")
        else:
            print("ไม่มีรายการราคาที่อัปเดตได้")

    # Step 2: Fetch & upsert world gold 99.99% (GOLD_9999_OZ) in THB/oz via yfinance
    upsert_world_gold_9999_price(fx_usd_thb)

    # Step 3: Update FX rates across portfolio_summary, stock_cash_balances, and other_cash_balances (USD & USDT)
    # then recalculate stock portfolio so subsequent snapshot step (record_total_wealth_snapshot) sees fresh values.
    update_fx_in_supabase(fx_usd_thb, fx_hkd_thb, fx_source, usdt_thb=usdt_thb)
    recalculate_stock_portfolio()


if __name__ == "__main__":
    main()
