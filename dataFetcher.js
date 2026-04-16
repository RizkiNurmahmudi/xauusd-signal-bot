// ================================================================
// dataFetcher.js — Ambil data candle multi-timeframe dari Twelve Data
// ================================================================

const config = require("./config");

const TIMEFRAME_MAP = {
  "1m": "1min", "3m": "3min", "5m": "5min", "15m": "15min",
  "30m": "30min", "1h": "1h", "4h": "4h", "1d": "1day",
};

/**
 * Fetch candle OHLCV dari Twelve Data
 */
async function fetchCandles(symbol = config.SYMBOL, timeframe = config.TIMEFRAME, limit = config.CANDLE_LIMIT) {
  const interval = TIMEFRAME_MAP[timeframe] || "5min";
  const url =
    `${config.DATA_API_URL}/time_series` +
    `?symbol=${encodeURIComponent(symbol)}` +
    `&interval=${interval}` +
    `&outputsize=${limit}` +
    `&apikey=${config.DATA_API_KEY}`;

  const res  = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} dari Twelve Data`);

  const json = await res.json();
  if (json.status === "error") throw new Error(`Twelve Data: ${json.message}`);
  if (!json.values || !Array.isArray(json.values)) throw new Error("Format response tidak valid.");

  // Reverse: Twelve Data paling baru di atas
  return json.values.reverse().map(bar => ({
    time:   bar.datetime,
    open:   parseFloat(bar.open),
    high:   parseFloat(bar.high),
    low:    parseFloat(bar.low),
    close:  parseFloat(bar.close),
    volume: parseFloat(bar.volume || 0),
  }));
}

/**
 * Fetch data untuk semua timeframe sekaligus (Primary + MTF + HTF)
 * @returns {{ primary, mid, high }}
 */
async function fetchMultiTimeframe() {
  console.log(`[DataFetcher] Fetching multi-timeframe: ${config.TIMEFRAME} + ${config.MTF_TIMEFRAME} + ${config.HTF_TIMEFRAME}`);

  const [primary, mid, high] = await Promise.all([
    fetchCandles(config.SYMBOL, config.TIMEFRAME,     config.CANDLE_LIMIT),
    fetchCandles(config.SYMBOL, config.MTF_TIMEFRAME, 100),
    fetchCandles(config.SYMBOL, config.HTF_TIMEFRAME, 100),
  ]);

  return { primary, mid, high };
}

/**
 * Fetch harga real-time (quote) terbaru
 */
async function fetchCurrentPrice(symbol = config.SYMBOL) {
  const url =
    `${config.DATA_API_URL}/price` +
    `?symbol=${encodeURIComponent(symbol)}` +
    `&apikey=${config.DATA_API_KEY}`;

  const res  = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return parseFloat(json.price);
}

/**
 * Fetch data primary saja
 */
async function fetchDefaultCandles() {
  return fetchCandles(config.SYMBOL, config.TIMEFRAME, config.CANDLE_LIMIT);
}

module.exports = { fetchCandles, fetchMultiTimeframe, fetchCurrentPrice, fetchDefaultCandles };
