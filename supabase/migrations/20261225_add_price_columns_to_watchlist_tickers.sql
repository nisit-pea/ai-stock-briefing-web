-- Add cached latest close price and 1-day % change columns to watchlist_tickers
-- so stock_briefing_pipeline.py can sync stock_prices -> watchlist_tickers -> portfolio_summary in the same run.
ALTER TABLE public.watchlist_tickers
    ADD COLUMN IF NOT EXISTS current_price NUMERIC(18, 4),
    ADD COLUMN IF NOT EXISTS change_pct NUMERIC(10, 4);

-- Backfill current_price and change_pct from the latest 2 valid closed trading days in stock_prices
WITH ranked_prices AS (
    SELECT
        ticker_id,
        close_price,
        ROW_NUMBER() OVER (PARTITION BY ticker_id ORDER BY trade_date DESC) AS rn
    FROM public.stock_prices
    WHERE close_price IS NOT NULL AND close_price > 0
),
latest_two AS (
    SELECT
        ticker_id,
        MAX(CASE WHEN rn = 1 THEN close_price END) AS latest_close,
        MAX(CASE WHEN rn = 2 THEN close_price END) AS prev_close
    FROM ranked_prices
    WHERE rn <= 2
    GROUP BY ticker_id
)
UPDATE public.watchlist_tickers w
SET
    current_price = lt.latest_close,
    change_pct = CASE
        WHEN lt.prev_close IS NOT NULL AND lt.prev_close > 0
        THEN ROUND(((lt.latest_close - lt.prev_close) / lt.prev_close) * 100.0, 2)
        ELSE NULL
    END
FROM latest_two lt
WHERE w.id = lt.ticker_id;
