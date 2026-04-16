// ================================================================
// config.js — Konfigurasi lengkap XAUUSD Signal Bot v2.0
// ================================================================

module.exports = {

  // ── Market ────────────────────────────────────────────────────
  SYMBOL:          "XAU/USD",
  TIMEFRAME:       "5m",          // Primary timeframe scalping
  HTF_TIMEFRAME:   "1h",          // Higher timeframe untuk trend bias
  MTF_TIMEFRAME:   "15m",         // Mid timeframe konfirmasi

  // ── Candle Data ───────────────────────────────────────────────
  CANDLE_LIMIT:    200,           // Jumlah candle yang diambil

  // ── Indikator Utama ───────────────────────────────────────────
  RSI_PERIOD:      14,
  STOCH_RSI_PERIOD:    14,
  STOCH_RSI_K:         3,
  STOCH_RSI_D:         3,
  EMA_FAST:        9,
  EMA_SLOW:        21,
  EMA_TREND:       50,            // EMA tambahan untuk konfirmasi trend
  MACD_FAST:       12,
  MACD_SLOW:       26,
  MACD_SIGNAL:     9,
  BB_PERIOD:       20,
  BB_MULTIPLIER:   2.0,
  ADX_PERIOD:      14,
  ATR_PERIOD:      14,
  VWAP_RESET:      "daily",       // Reset VWAP tiap hari

  // ── Zona RSI ─────────────────────────────────────────────────
  RSI_OVERSOLD:       30,
  RSI_OVERBOUGHT:     70,
  RSI_OVERSOLD_EXIT:  35,         // Exiting oversold zone
  RSI_OVERBOUGHT_EXIT:65,         // Exiting overbought zone
  STOCH_OVERSOLD:     20,
  STOCH_OVERBOUGHT:   80,

  // ── ADX Threshold ─────────────────────────────────────────────
  ADX_TRENDING:    25,            // ADX > 25 = trending (sinyal valid)
  ADX_STRONG:      40,            // ADX > 40 = trend sangat kuat
  ADX_RANGING:     20,            // ADX < 20 = sideways (hindari entry)

  // ── Filter Sinyal ─────────────────────────────────────────────
  MAX_CROSSOVER_CANDLES_AGO: 3,
  MIN_ATR_PERCENT:           0.04,  // Min ATR sbg % harga
  MIN_VOLUME_MULTIPLIER:     1.2,   // Volume harus 1.2x rata-rata 20 candle
  MAX_SPREAD_PERCENT:        0.05,  // Max spread yang ditoleransi

  // ── Candlestick Pattern ───────────────────────────────────────
  MIN_BODY_RATIO:  0.5,           // Body candle minimal 50% dari total range
  PIN_BAR_WICK:    2.0,           // Wick minimal 2x body size untuk pin bar

  // ── Multi-Timeframe ───────────────────────────────────────────
  MTF_REQUIRED:    true,          // Wajib alignment HTF sebelum entry

  // ── Session Trading (UTC) ─────────────────────────────────────
  SESSIONS: {
    london:  { start: 7,  end: 10 },   // 07:00–10:00 UTC
    ny:      { start: 12, end: 17 },   // 12:30–17:00 UTC
    overlap: { start: 12, end: 15 },   // Overlap terbaik
  },
  SESSION_FILTER_ENABLED: true,

  // ── News Filter ───────────────────────────────────────────────
  NEWS_FILTER_ENABLED:      true,
  NEWS_BLACKOUT_MINUTES:    30,   // Blokir ±30 menit dari high-impact news
  NEWS_API_URL: "https://nfs.faireconomy.media/ff_calendar_thisweek.json",

  // ── Risk Management ───────────────────────────────────────────
  RISK_PERCENT:          1.5,     // Risiko per trade 1–2%
  MAX_DAILY_LOSS_PERCENT: 3.0,    // Stop trading jika daily loss > 3%
  MAX_CONSECUTIVE_LOSS:  3,       // Stop jika 3 loss berturut-turut
  ATR_SL_MULTIPLIER:     1.5,     // SL = entry ± (ATR × 1.5)
  TP_RATIOS:             [1, 2, 3],
  TRAILING_STOP_ENABLED: true,
  BREAKEVEN_AFTER_TP1:   true,

  // ── Swing Lookback ────────────────────────────────────────────
  SWING_LOOKBACK:  15,

  // ── Data API (Twelve Data) ────────────────────────────────────
  DATA_API_KEY:  process.env.TWELVE_DATA_API_KEY || "YOUR_TWELVE_DATA_API_KEY",
  DATA_API_URL:  "https://api.twelvedata.com",

  // ── Telegram ─────────────────────────────────────────────────
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || "YOUR_BOT_TOKEN",
  TELEGRAM_CHAT_ID:   process.env.TELEGRAM_CHAT_ID   || "YOUR_CHAT_ID",

  // ── Bot Behavior ──────────────────────────────────────────────
  SCAN_INTERVAL_MS:         5 * 60 * 1000,   // Auto-scan tiap 5 menit
  SIGNAL_COOLDOWN_MS:       10 * 60 * 1000,  // Cooldown 10 menit antar sinyal
  DAILY_REPORT_HOUR_UTC:    22,               // Kirim laporan harian jam 22:00 UTC
  MIN_SIGNAL_CONFIDENCE:    "Medium",         // Hanya kirim sinyal Medium/High

  // ── Backtester ────────────────────────────────────────────────
  BACKTEST_CANDLES:   500,
  BACKTEST_TIMEFRAME: "5m",
};
