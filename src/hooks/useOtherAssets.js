import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toFiniteNumber } from '../lib/formatters';

const ADD_TYPES = new Set(['BUY', 'SWITCH_IN']);
const SUBTRACT_TYPES = new Set(['SELL', 'SWITCH_OUT']);
const QTY_EPSILON = 1e-10;

function resolvePriceValue(priceRow) {
  if (!priceRow || typeof priceRow !== 'object') return null;
  return toFiniteNumber(
    priceRow?.price_thb ??
      priceRow?.price ??
      priceRow?.close_price ??
      priceRow?.nav_thb ??
      priceRow?.unit_price ??
      null
  );
}

function getDefaultUnitByClass(assetClass) {
  const key = String(assetClass ?? '').trim().toUpperCase();
  if (key === 'GOLD_TH') return 'บาททองคำ';
  if (key === 'CRYPTO') return 'เหรียญ';
  if (key === 'RMF' || key === 'LTF' || key === 'PVD') return 'หน่วย';
  return 'หน่วย';
}

export function useOtherAssets(assetClasses = []) {
  const classesKey = useMemo(
    () =>
      (Array.isArray(assetClasses) ? assetClasses : [])
        .map((c) => String(c ?? '').trim().toUpperCase())
        .filter(Boolean)
        .join(','),
    [assetClasses]
  );

  const normalizedClasses = useMemo(
    () => (classesKey ? classesKey.split(',') : []),
    [classesKey]
  );

  const [assets, setAssets] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [latestPriceBySymbol, setLatestPriceBySymbol] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    if (!supabase) {
      setAssets([]);
      setTransactions([]);
      setLatestPriceBySymbol({});
      setLoading(false);
      setError('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      return;
    }

    if (normalizedClasses.length === 0) {
      setAssets([]);
      setTransactions([]);
      setLatestPriceBySymbol({});
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 1. Fetch active master assets & transactions in parallel
      const [assetsRes, txRes] = await Promise.all([
        supabase
          .from('other_assets_master')
          .select('*')
          .in('asset_class', normalizedClasses)
          .eq('is_active', true)
          .order('symbol', { ascending: true }),
        supabase
          .from('other_transactions')
          .select('*')
          .in('asset_class', normalizedClasses)
          .order('tx_date', { ascending: false })
          .order('id', { ascending: false }),
      ]);

      if (assetsRes?.error) throw assetsRes.error;
      if (txRes?.error) throw txRes.error;

      const rawAssets = Array.isArray(assetsRes?.data) ? assetsRes.data : [];
      const rawTx = Array.isArray(txRes?.data) ? txRes.data : [];

      const normalizedAssets = rawAssets
        .map((item) => {
          const symbol = String(item?.symbol ?? '').trim().toUpperCase();
          const assetClass = String(item?.asset_class ?? '').trim().toUpperCase();
          return {
            ...item,
            symbol,
            asset_class: assetClass,
            asset_name: item?.asset_name ?? item?.name ?? symbol,
            unit: item?.unit ?? getDefaultUnitByClass(assetClass),
            market_source: item?.price_source ?? item?.source ?? item?.market ?? null,
          };
        })
        .filter((item) => Boolean(item.symbol));

      const normalizedTx = rawTx.map((tx) => ({
        ...tx,
        id: tx?.id ?? null,
        tx_date: tx?.tx_date ?? null,
        symbol: String(tx?.symbol ?? '').trim().toUpperCase(),
        asset_class: String(tx?.asset_class ?? '').trim().toUpperCase(),
        tx_type: String(tx?.tx_type ?? '').trim().toUpperCase(),
        quantity: toFiniteNumber(tx?.quantity) ?? 0,
        price_per_unit: toFiniteNumber(tx?.price_per_unit) ?? 0,
        fee: toFiniteNumber(tx?.fee) ?? 0,
        total_amount_thb: toFiniteNumber(tx?.total_amount_thb) ?? 0,
        note: tx?.note ?? '',
      }));

      // 2. Fetch latest prices from other_asset_prices for all relevant symbols
      const symbolSet = new Set();
      for (const a of normalizedAssets) {
        if (a.symbol) symbolSet.add(a.symbol);
      }
      for (const tx of normalizedTx) {
        if (tx.symbol) symbolSet.add(tx.symbol);
      }
      const uniqueSymbols = Array.from(symbolSet);

      const priceMap = {};
      if (uniqueSymbols.length > 0) {
        const pricesRes = await supabase
          .from('other_asset_prices')
          .select('*')
          .in('symbol', uniqueSymbols)
          .order('price_date', { ascending: false });

        if (pricesRes?.error) {
          console.warn('Failed to fetch other_asset_prices:', pricesRes.error);
        } else {
          const priceRows = Array.isArray(pricesRes?.data) ? pricesRes.data : [];
          for (const pRow of priceRows) {
            const sym = String(pRow?.symbol ?? '').trim().toUpperCase();
            if (!sym || priceMap[sym]) continue;
            const priceVal = resolvePriceValue(pRow);
            if (priceVal === null) continue;
            priceMap[sym] = {
              price_thb: priceVal,
              price_date: pRow?.price_date ?? null,
              source: pRow?.source ?? pRow?.price_source ?? null,
            };
          }
        }
      }

      setAssets(normalizedAssets);
      setTransactions(normalizedTx);
      setLatestPriceBySymbol(priceMap);
    } catch (err) {
      console.error('Failed to fetch other assets data:', err);
      setError(err?.message ?? 'ไม่สามารถโหลดข้อมูลสินทรัพย์จาก Supabase ได้');
    } finally {
      setLoading(false);
    }
  }, [normalizedClasses]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Compute holdings matching v_total_wealth_current formulas
  const holdings = useMemo(() => {
    const masterBySymbol = new Map();
    for (const a of assets) {
      masterBySymbol.set(a.symbol, a);
    }

    const aggBySymbol = new Map();
    for (const tx of transactions) {
      const sym = tx?.symbol;
      if (!sym) continue;
      if (!aggBySymbol.has(sym)) {
        aggBySymbol.set(sym, {
          symbol: sym,
          asset_class: tx?.asset_class ?? masterBySymbol.get(sym)?.asset_class ?? '',
          netQuantity: 0,
          netCostThb: 0,
        });
      }
      const bucket = aggBySymbol.get(sym);
      if (ADD_TYPES.has(tx.tx_type)) {
        bucket.netQuantity += tx.quantity;
        bucket.netCostThb += tx.total_amount_thb;
      } else if (SUBTRACT_TYPES.has(tx.tx_type)) {
        bucket.netQuantity -= tx.quantity;
        bucket.netCostThb -= tx.total_amount_thb;
      }
    }

    const result = [];
    for (const [sym, agg] of aggBySymbol.entries()) {
      const master = masterBySymbol.get(sym);
      const priceInfo = latestPriceBySymbol[sym] ?? null;

      const rawQty = agg.netQuantity;
      const netQuantity = Math.abs(rawQty) < QTY_EPSILON ? 0 : rawQty;
      const netCostThb =
        netQuantity <= 0 && Math.abs(agg.netCostThb) < 0.01 ? 0 : agg.netCostThb;

      const avgCostThb = netQuantity > 0 ? netCostThb / netQuantity : 0;
      const latestPriceThb = priceInfo?.price_thb ?? null;
      const marketValueThb = netQuantity * (latestPriceThb ?? 0);
      const unrealizedPnlThb = marketValueThb - netCostThb;
      const roiPct = netCostThb > 0 ? (unrealizedPnlThb / netCostThb) * 100 : 0;
      const assetClass = master?.asset_class ?? agg.asset_class ?? '';

      result.push({
        symbol: sym,
        asset_class: assetClass,
        asset_name: master?.asset_name ?? sym,
        unit: master?.unit ?? getDefaultUnitByClass(assetClass),
        market_source: master?.market_source ?? priceInfo?.source ?? null,
        netQuantity,
        netCostThb,
        avgCostThb,
        latestPriceThb,
        latestPriceDate: priceInfo?.price_date ?? null,
        marketValueThb,
        unrealizedPnlThb,
        roiPct,
      });
    }

    return result.sort((a, b) => b.marketValueThb - a.marketValueThb);
  }, [assets, transactions, latestPriceBySymbol]);

  const summary = useMemo(() => {
    let totalValueThb = 0;
    let totalCostThb = 0;
    let totalPnlThb = 0;

    for (const h of holdings) {
      if (h.netQuantity <= 0) continue;
      totalValueThb += h.marketValueThb;
      totalCostThb += h.netCostThb;
      totalPnlThb += h.unrealizedPnlThb;
    }

    const totalRoiPct = totalCostThb > 0 ? (totalPnlThb / totalCostThb) * 100 : 0;

    return {
      totalValueThb,
      totalCostThb,
      totalPnlThb,
      totalRoiPct,
    };
  }, [holdings]);

  const addTransaction = useCallback(
    async (payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      const { error: insertError } = await supabase
        .from('other_transactions')
        .insert(payload);

      if (insertError) throw insertError;
      await fetchAll();
    },
    [fetchAll]
  );

  const updateTransaction = useCallback(
    async (id, payload) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสรายการที่ต้องการแก้ไข');
      }
      const { id: _ignoredId, ...safePayload } = payload ?? {};
      const { error: updateError } = await supabase
        .from('other_transactions')
        .update(safePayload)
        .eq('id', id);

      if (updateError) throw updateError;
      await fetchAll();
    },
    [fetchAll]
  );

  const deleteTransaction = useCallback(
    async (id) => {
      if (!supabase) {
        throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase');
      }
      if (id === null || id === undefined) {
        throw new Error('ไม่พบรหัสรายการที่ต้องการลบ');
      }
      const { error: deleteError } = await supabase
        .from('other_transactions')
        .delete()
        .eq('id', id);

      if (deleteError) throw deleteError;
      await fetchAll();
    },
    [fetchAll]
  );

  return {
    assets,
    holdings,
    transactions,
    summary,
    loading,
    error,
    refetch: fetchAll,
    addTransaction,
    updateTransaction,
    deleteTransaction,
  };
}
