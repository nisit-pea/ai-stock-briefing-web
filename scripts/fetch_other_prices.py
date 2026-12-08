import os
from datetime import datetime, timedelta, timezone
import requests
from dotenv import load_dotenv
from supabase import create_client, Client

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


def main():
    res = (
        supabase.table("other_assets_master")
        .select("symbol, asset_class, amc_or_exchange")
        .eq("is_active", True)
        .execute()
    )
    assets = res.data or []
    if not assets:
        print("ไม่พบสินทรัพย์ที่ is_active = true ใน other_assets_master")
        return

    classes_needed = {a["asset_class"] for a in assets}
    bitkub_prices = fetch_bitkub_tickers() if "CRYPTO" in classes_needed else {}
    binance_prices = fetch_binance_tickers() if "CRYPTO" in classes_needed else {}
    usdt_thb = bitkub_prices.get("THB_USDT", 0.0)
    gold_result = fetch_thai_gold_bar_buy() if "GOLD_TH" in classes_needed else None

    rows_to_upsert = []

    for asset in assets:
        symbol = asset["symbol"].strip()
        asset_class = asset["asset_class"].strip().upper()
        exchange = (asset.get("amc_or_exchange") or "").strip().lower()

        if asset_class == "GOLD_TH":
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


if __name__ == "__main__":
    main()
