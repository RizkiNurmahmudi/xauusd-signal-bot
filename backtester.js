// ================================================================
// backtester.js — Backtesting engine XAUUSD Signal Bot v2.0
// Simulasi trading pada data historis untuk mengukur winrate
// ================================================================

const config       = require("./config");
const { analyzeSignal } = require("./signalEngine");

/**
 * Simulasikan hasil satu trade berdasarkan candle berikutnya
 * @param {{ signal, entryPrice, stopLoss, tp1, tp2, tp3 }} signalResult
 * @param {object[]} futureCandles  - Candle setelah entry
 * @returns {{ outcome, hitLevel, pnlR, candlesHeld }}
 */
function simulateTrade(signalResult, futureCandles) {
  const { signal, entryPrice, stopLoss, tp1, tp3 } = signalResult;
  const risk = Math.abs(entryPrice - stopLoss);
  if (risk === 0 || futureCandles.length === 0) {
    return { outcome: "EXPIRED", hitLevel: null, pnlR: 0, candlesHeld: 0 };
  }

  for (let i = 0; i < Math.min(futureCandles.length, 60); i++) {
    const c = futureCandles[i];

    if (signal === "LONG") {
      // Check SL dahulu (wick low)
      if (c.low <= stopLoss) {
        return { outcome: "LOSS", hitLevel: "SL", pnlR: -1, candlesHeld: i + 1 };
      }
      // Check TP3 (target akhir)
      if (c.high >= tp3) {
        return { outcome: "WIN", hitLevel: "TP3", pnlR: 3, candlesHeld: i + 1 };
      }
      // Check TP1 sebagai partial win
      if (c.high >= tp1) {
        // Setelah TP1 hit, geser SL ke BE — simulasi konservatif
        if (c.low <= entryPrice) {
          return { outcome: "BREAKEVEN", hitLevel: "TP1+BE", pnlR: 0.5, candlesHeld: i + 1 };
        }
      }
    } else if (signal === "SHORT") {
      if (c.high >= stopLoss) {
        return { outcome: "LOSS", hitLevel: "SL", pnlR: -1, candlesHeld: i + 1 };
      }
      if (c.low <= tp3) {
        return { outcome: "WIN", hitLevel: "TP3", pnlR: 3, candlesHeld: i + 1 };
      }
      if (c.low <= tp1) {
        if (c.high >= entryPrice) {
          return { outcome: "BREAKEVEN", hitLevel: "TP1+BE", pnlR: 0.5, candlesHeld: i + 1 };
        }
      }
    }
  }

  return { outcome: "EXPIRED", hitLevel: "TIMEOUT", pnlR: 0, candlesHeld: 60 };
}

/**
 * Jalankan backtest pada data historis
 * @param {object[]} candles         - Array candle historis (primary TF)
 * @param {object[]} mtfCandles      - Array candle MTF (opsional)
 * @param {object[]} htfCandles      - Array candle HTF (opsional)
 * @param {number}   warmupPeriod    - Jumlah candle warm-up sebelum mulai scan
 * @returns {object} Hasil backtest lengkap
 */
function runBacktest(candles, mtfCandles = null, htfCandles = null, warmupPeriod = 60) {
  console.log(`[Backtester] Mulai backtest pada ${candles.length} candle...`);

  const results    = [];
  let wins = 0, losses = 0, breakevens = 0, expired = 0, noTrades = 0;
  let totalPnLR    = 0;
  let maxDrawdown  = 0, runningEquity = 0, peakEquity = 0;
  let signalIndex  = 0;

  for (let i = warmupPeriod; i < candles.length - 30; i++) {
    const slice   = candles.slice(0, i + 1);
    const signal  = analyzeSignal(slice, mtfCandles, htfCandles);

    if (signal.signal === "NO_TRADE") {
      noTrades++;
      continue;
    }

    // Hindari entry berturut-turut (cooldown 5 candle)
    if (results.length > 0) {
      const lastTrade = results[results.length - 1];
      if (i - lastTrade.barIndex < 5) continue;
    }

    // Simulasikan trade pada candle berikutnya
    const futureCandles = candles.slice(i + 1, i + 61);
    const outcome       = simulateTrade(signal, futureCandles);

    const tradeResult = {
      barIndex:    i,
      time:        candles[i].time,
      signal:      signal.signal,
      entryPrice:  signal.entryPrice,
      stopLoss:    signal.stopLoss,
      tp1:         signal.tp1,
      tp3:         signal.tp3,
      confidence:  signal.confidence,
      htfTrend:    signal.htfTrend,
      mtfTrend:    signal.mtfTrend,
      adx:         signal.adx,
      rsi:         signal.rsi,
      condsMet:    signal.conditionsMet,
      ...outcome,
    };

    results.push(tradeResult);
    totalPnLR   += outcome.pnlR;
    runningEquity += outcome.pnlR;
    if (runningEquity > peakEquity) peakEquity = runningEquity;
    const dd = peakEquity - runningEquity;
    if (dd > maxDrawdown) maxDrawdown = dd;

    if      (outcome.outcome === "WIN")       wins++;
    else if (outcome.outcome === "LOSS")      losses++;
    else if (outcome.outcome === "BREAKEVEN") breakevens++;
    else                                      expired++;

    signalIndex++;
  }

  const total     = wins + losses + breakevens;
  const winrate   = total === 0 ? 0 : (wins / total * 100);
  const avgWinR   = wins === 0   ? 0 : results.filter(r => r.outcome === "WIN").reduce((s, r) => s + r.pnlR, 0) / wins;
  const avgLossR  = losses === 0 ? 0 : Math.abs(results.filter(r => r.outcome === "LOSS").reduce((s, r) => s + r.pnlR, 0) / losses);
  const pf        = avgLossR === 0 ? Infinity : (avgWinR * wins) / (avgLossR * losses);
  const expectancy = total === 0 ? 0 : (winrate / 100) * avgWinR - (1 - winrate / 100) * avgLossR;

  // Breakdown confidence
  const highConf   = results.filter(r => r.confidence === "High");
  const medConf    = results.filter(r => r.confidence === "Medium");
  const highWinrate = highConf.length === 0 ? 0 :
    highConf.filter(r => r.outcome === "WIN").length / highConf.length * 100;
  const medWinrate  = medConf.length === 0  ? 0 :
    medConf.filter(r => r.outcome === "WIN").length  / medConf.length  * 100;

  const summary = {
    // Overview
    totalCandles:   candles.length,
    warmupPeriod,
    totalSignals:   signalIndex,
    noTradeSkipped: noTrades,

    // Results
    wins, losses, breakevens, expired,
    total,
    winrate:        parseFloat(winrate.toFixed(1)),

    // Metrics
    avgWinR:        parseFloat(avgWinR.toFixed(2)),
    avgLossR:       parseFloat(avgLossR.toFixed(2)),
    profitFactor:   isFinite(pf) ? parseFloat(pf.toFixed(2)) : "∞",
    expectancy:     parseFloat(expectancy.toFixed(3)),
    netPnLR:        parseFloat(totalPnLR.toFixed(2)),
    maxDrawdownR:   parseFloat(maxDrawdown.toFixed(2)),

    // Confidence breakdown
    highConfidence: {
      total:   highConf.length,
      winrate: parseFloat(highWinrate.toFixed(1)),
    },
    medConfidence: {
      total:   medConf.length,
      winrate: parseFloat(medWinrate.toFixed(1)),
    },

    // Sample trades
    trades: results.slice(-20), // 20 trade terakhir
  };

  return summary;
}

/**
 * Format hasil backtest untuk Telegram
 */
function formatBacktestReport(summary) {
  const pfLabel   = typeof summary.profitFactor === "number"
    ? (summary.profitFactor >= 2 ? "🔥 Excellent" : summary.profitFactor >= 1.5 ? "✅ Good" : "⚠️ Poor")
    : "∞";

  const winEmoji  = summary.winrate >= 65 ? "🔥" : summary.winrate >= 55 ? "✅" : "⚠️";

  return (
`📈 *BACKTEST RESULTS — XAUUSD v2.0*
Candle Data: \`${summary.totalCandles}\` candle
Warm-up: \`${summary.warmupPeriod}\` candle

━━━━━━━━━━━━━━━━━━━━━
📡 *Signal Statistics*
Total Sinyal:   \`${summary.totalSignals}\`
No Trade Skip:  \`${summary.noTradeSkipped}\`

━━━━━━━━━━━━━━━━━━━━━
${winEmoji} *Trade Results*
WIN:        \`${summary.wins}\`
LOSS:       \`${summary.losses}\`
BREAKEVEN:  \`${summary.breakevens}\`
EXPIRED:    \`${summary.expired}\`
Total:      \`${summary.total}\`

*Winrate: \`${summary.winrate}%\`*

━━━━━━━━━━━━━━━━━━━━━
📊 *Performance Metrics*
Avg Win:      \`+${summary.avgWinR}R\`
Avg Loss:     \`-${summary.avgLossR}R\`
Profit Factor: \`${summary.profitFactor}\` ${pfLabel}
Expectancy:   \`${summary.expectancy}R/trade\`
Net P&L:      \`${summary.netPnLR > 0 ? "+" : ""}${summary.netPnLR}R\`
Max Drawdown: \`${summary.maxDrawdownR}R\`

━━━━━━━━━━━━━━━━━━━━━
🎯 *Breakdown by Confidence*
HIGH Confidence: \`${summary.highConfidence.total}\` trades — WR \`${summary.highConfidence.winrate}%\`
MED Confidence:  \`${summary.medConfidence.total}\` trades — WR \`${summary.medConfidence.winrate}%\``
  );
}

module.exports = { runBacktest, simulateTrade, formatBacktestReport };
