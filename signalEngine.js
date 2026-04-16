// ================================================================
// signalEngine.js — Engine sinyal v3.0 dengan SMC Integration
// RSI + Stochastic RSI + EMA Crossover + MACD + Bollinger Bands +
// VWAP + ADX + Volume + Candlestick Pattern + MTF Analysis + SMC
// ================================================================

const config = require("./config");
const {
  calculateEMA,
  calculateRSI,
  calculateStochasticRSI,
  calculateMACD,
  calculateBollingerBands,
  calculateVWAP,
  calculateATR,
  calculateADX,
  analyzeVolume,
  detectCrossover,
  detectCandlestickPattern,
  findSwingLow,
  findSwingHigh,
  findNearestRoundLevel,
  isNearKeyLevel,
  calculateHistoricalVolatility,
  findSwingsDetailed,
  detectBOS,
  detectChoCh,
} = require("./indicators");

const {
  detectFVG,
  detectOrderBlock,
  LiquidityZoneManager,
  analyzeSMC,
} = require("./smcEngine");

const {
  calculateDynamicSL,
  calculateTPLevels,
} = require("./riskManager");

// ──────────────────────────────────────────────────────────────
//  HELPERS
// ──────────────────────────────────────────────────────────────

const fmt = (n, d = 2) => n !== null && n !== undefined ? parseFloat(n.toFixed(d)) : null;

function last(arr, offset = 0) {
  if (!arr || arr.length === 0) return null;
  const val = arr[arr.length - 1 - offset];
  return val !== undefined ? val : null;
}

/**
 * Analisa trend dari Higher Timeframe
 * @returns {"BULLISH"|"BEARISH"|"NEUTRAL"}
 */
function analyzeHTFTrend(htfCandles) {
  if (!htfCandles || htfCandles.length < 50) return "NEUTRAL";

  const closes   = htfCandles.map(c => c.close);
  const ema21    = last(calculateEMA(closes, 21));
  const ema50    = last(calculateEMA(closes, 50));
  const rsi      = last(calculateRSI(closes, 14));
  const current  = last(closes);

  if (!ema21 || !ema50) return "NEUTRAL";

  let bullScore = 0, bearScore = 0;
  if (current > ema21)  bullScore++;
  if (current < ema21)  bearScore++;
  if (ema21 > ema50)    bullScore++;
  if (ema21 < ema50)    bearScore++;
  if (rsi && rsi > 50)  bullScore++;
  if (rsi && rsi < 50)  bearScore++;

  if (bullScore >= 2) return "BULLISH";
  if (bearScore >= 2) return "BEARISH";
  return "NEUTRAL";
}

/**
 * Analisa trend dari Mid Timeframe (15m)
 */
function analyzeMTFTrend(mtfCandles) {
  if (!mtfCandles || mtfCandles.length < 30) return "NEUTRAL";
  const closes  = mtfCandles.map(c => c.close);
  const ema9    = last(calculateEMA(closes, 9));
  const ema21   = last(calculateEMA(closes, 21));
  const current = last(closes);
  if (!ema9 || !ema21) return "NEUTRAL";
  if (current > ema9 && ema9 > ema21) return "BULLISH";
  if (current < ema9 && ema9 < ema21) return "BEARISH";
  return "NEUTRAL";
}

/**
 * Hitung skor confidence berdasarkan kondisi terpenuhi
 */
function calcConfidence(conditions) {
  const met   = conditions.filter(c => c.met).length;
  const total = conditions.length;
  const ratio = met / total;
  if (ratio === 1)     return "High";
  if (ratio >= 0.75)   return "Medium";
  if (ratio >= 0.5)    return "Low";
  return "Insufficient";
}

/**
 * Cek apakah confidence memenuhi threshold minimum
 */
function meetsMinConfidence(confidence) {
  const rank = { Insufficient: 0, Low: 1, Medium: 2, High: 3 };
  const min  = { Insufficient: 0, Low: 1, Medium: 2, High: 3 };
  return rank[confidence] >= min[config.MIN_SIGNAL_CONFIDENCE];
}

// ──────────────────────────────────────────────────────────────
//  MAIN SIGNAL ENGINE
// ──────────────────────────────────────────────────────────────

/**
 * Analisa candle primary dan generate sinyal trading
 * @param {object[]} primaryCandles  - Candle 5M
 * @param {object[]} mtfCandles      - Candle 15M (opsional)
 * @param {object[]} htfCandles      - Candle 1H (opsional)
 * @returns {object} Hasil sinyal lengkap
 */
function analyzeSignal(primaryCandles, mtfCandles = null, htfCandles = null) {

  // ── 1. Validasi data minimum ──────────────────────────────
  const minLen = config.EMA_SLOW + config.RSI_PERIOD + 10;
  if (!primaryCandles || primaryCandles.length < minLen) {
    return noTrade("Data candle tidak cukup untuk analisis.", {});
  }

  const closes  = primaryCandles.map(c => c.close);
  const candle  = primaryCandles[primaryCandles.length - 1]; // candle terbaru

  // ── 2. Kalkulasi semua indikator ──────────────────────────
  const ema9Arr    = calculateEMA(closes, config.EMA_FAST);
  const ema21Arr   = calculateEMA(closes, config.EMA_SLOW);
  const ema50Arr   = calculateEMA(closes, config.EMA_TREND);
  const rsiArr     = calculateRSI(closes, config.RSI_PERIOD);
  const stochRsi   = calculateStochasticRSI(closes, config.STOCH_RSI_PERIOD, config.STOCH_RSI_PERIOD, config.STOCH_RSI_K, config.STOCH_RSI_D);
  const macd       = calculateMACD(closes, config.MACD_FAST, config.MACD_SLOW, config.MACD_SIGNAL);
  const bb         = calculateBollingerBands(closes, config.BB_PERIOD, config.BB_MULTIPLIER);
  const vwapArr    = calculateVWAP(primaryCandles);
  const { atr }    = calculateATR(primaryCandles, config.ATR_PERIOD);
  const adx        = calculateADX(primaryCandles, config.ADX_PERIOD);
  const volume     = analyzeVolume(primaryCandles);
  const pattern    = detectCandlestickPattern(primaryCandles);
  const hv         = calculateHistoricalVolatility(closes);

  // Nilai terkini
  const ema9    = last(ema9Arr);
  const ema21   = last(ema21Arr);
  const ema50   = last(ema50Arr);
  const rsi     = last(rsiArr);
  const rsiPrev = last(rsiArr, 1);
  const stochK  = last(stochRsi.k);
  const stochD  = last(stochRsi.d);
  const stochKPrev = last(stochRsi.k, 1);
  const macdHist   = last(macd.histogram);
  const macdHistPrev = last(macd.histogram, 1);
  const bbUpper = last(bb.upper);
  const bbLower = last(bb.lower);
  const bbMid   = last(bb.middle);
  const bbWidth = last(bb.bandwidth);
  const bbPctB  = last(bb.percentB);
  const vwap    = last(vwapArr);
  const price   = candle.close;

  // Validasi indikator
  if (!ema9 || !ema21 || !rsi) {
    return noTrade("Indikator belum cukup data.", {});
  }

  // ── 3. EMA Crossover ─────────────────────────────────────
  const crossover = detectCrossover(ema9Arr, ema21Arr, config.MAX_CROSSOVER_CANDLES_AGO + 1);

  // ── 4. ADX: Market condition ──────────────────────────────
  const isTrending = adx.adx >= config.ADX_TRENDING;
  const isRanging  = adx.adx < config.ADX_RANGING;

  if (isRanging && crossover.type === null) {
    return noTrade(
      `Market sedang sideways (ADX: ${fmt(adx.adx)}). EMA crossover tidak reliable.`,
      buildIndicators(rsi, stochK, stochD, ema9, ema21, ema50, vwap, adx, macdHist, bbWidth, bbPctB, volume, pattern, hv, atr)
    );
  }

  // ── 5. Filter volatilitas rendah ──────────────────────────
  const atrPct = (atr / price) * 100;
  if (atrPct < config.MIN_ATR_PERCENT) {
    return noTrade(
      `Volatilitas terlalu rendah (ATR: ${fmt(atrPct, 3)}%). Tunggu ekspansi volatilitas.`,
      buildIndicators(rsi, stochK, stochD, ema9, ema21, ema50, vwap, adx, macdHist, bbWidth, bbPctB, volume, pattern, hv, atr)
    );
  }

  // ── 6. BB Squeeze filter ──────────────────────────────────
  const isbbSqueeze = bbWidth !== null && bbWidth < 0.5;
  if (isbbSqueeze) {
    return noTrade(
      `Bollinger Bands squeeze (width: ${fmt(bbWidth, 3)}%). Tunggu breakout volatilitas.`,
      buildIndicators(rsi, stochK, stochD, ema9, ema21, ema50, vwap, adx, macdHist, bbWidth, bbPctB, volume, pattern, hv, atr)
    );
  }

  // ── 7. Multi-Timeframe bias ───────────────────────────────
  const htfTrend = analyzeHTFTrend(htfCandles);
  const mtfTrend = analyzeMTFTrend(mtfCandles);

  // ── 8. Support & Resistance levels ───────────────────────
  const { support: roundSupport, resistance: roundResistance } = findNearestRoundLevel(price, 50);
  const nearResistance = isNearKeyLevel(price, roundResistance, atr, 1.5);
  const nearSupport    = isNearKeyLevel(price, roundSupport, atr, 1.5);
  const swingLow       = findSwingLow(primaryCandles, config.SWING_LOOKBACK);
  const swingHigh      = findSwingHigh(primaryCandles, config.SWING_LOOKBACK);

  // ── 9. SMC Analysis ──────────────────────────────────────
  const smcAnalysis = analyzeSMC(primaryCandles);
  const smcZones = smcAnalysis.zones || [];
  const inSMCZone = smcZones.length > 0 && smcZones.some(z => {
    const minPrice = Math.min(z.topPrice, z.bottomPrice);
    const maxPrice = Math.max(z.topPrice, z.bottomPrice);
    return price >= minPrice && price <= maxPrice;
  });
  const nearestSMCZone = smcZones.length > 0 ? smcZones.reduce((nearest, zone) => {
    const zoneMid = (zone.topPrice + zone.bottomPrice) / 2;
    const dist = Math.abs(price - zoneMid);
    return dist < nearest.distance ? { zone, distance: dist } : nearest;
  }, { distance: Infinity }) : null;

  // ──────────────────────────────────────────────────────────
  //  LONG SETUP EVALUATION
  // ──────────────────────────────────────────────────────────
  if (crossover.type === "bullish" && crossover.candlesAgo <= config.MAX_CROSSOVER_CANDLES_AGO) {

    const conditions = [
      {
        label: "RSI Oversold/Exiting",
        met:   rsi <= config.RSI_OVERSOLD_EXIT,
        desc:  `RSI ${fmt(rsi)} ≤ ${config.RSI_OVERSOLD_EXIT}`,
      },
      {
        label: "Stochastic RSI Oversold",
        met:   stochK !== null && stochK <= config.STOCH_OVERSOLD + 10,
        desc:  `StochRSI K: ${fmt(stochK)}`,
      },
      {
        label: "Stochastic K cross D",
        met:   stochK !== null && stochKPrev !== null && stochK > stochD && stochKPrev <= stochD,
        desc:  "StochRSI K cross D ke atas",
      },
      {
        label: "Price above EMA9 & EMA21",
        met:   price > ema9 && price > ema21,
        desc:  `Close ${fmt(price)} > EMA9 ${fmt(ema9)} & EMA21 ${fmt(ema21)}`,
      },
      {
        label: "Price above VWAP",
        met:   vwap !== null && price > vwap,
        desc:  `Close ${fmt(price)} > VWAP ${fmt(vwap)}`,
      },
      {
        label: "RSI Moving Up",
        met:   rsiPrev !== null && rsi > rsiPrev,
        desc:  `RSI naik dari ${fmt(rsiPrev)} → ${fmt(rsi)}`,
      },
      {
        label: "MACD Histogram Bullish",
        met:   macdHist !== null && macdHistPrev !== null && macdHist > macdHistPrev && macdHist > 0,
        desc:  `MACD hist ${fmt(macdHist, 3)} naik`,
      },
      {
        label: "Price near/at BB Lower",
        met:   bbPctB !== null && bbPctB <= 0.3,
        desc:  `%B ${fmt(bbPctB, 2)} (dekat lower band)`,
      },
      {
        label: "Volume Konfirmasi",
        met:   volume.isAboveAvg,
        desc:  `Volume ratio: ${volume.ratio}x avg`,
      },
      {
        label: "Candlestick Pattern Bullish",
        met:   pattern.bias === "bullish",
        desc:  pattern.pattern ? `Pattern: ${pattern.pattern}` : "Tidak ada pattern",
      },
      {
        label: "MTF Trend Alignment",
        met:   mtfTrend !== "BEARISH",
        desc:  `MTF (15M): ${mtfTrend}`,
      },
      {
        label: "HTF Trend Alignment",
        met:   htfTrend !== "BEARISH",
        desc:  `HTF (1H): ${htfTrend}`,
      },
      {
        label: "ADX Trending",
        met:   isTrending,
        desc:  `ADX: ${fmt(adx.adx)} (${isTrending ? "Trending" : "Lemah"})`,
      },
      {
        label: "Not Near Resistance",
        met:   !nearResistance,
        desc:  nearResistance ? `⚠️ Dekat resistance ${roundResistance}` : "Aman dari resistance",
      },
      {
        label: "SMC Zone Alignment (OB/FVG)",
        met:   inSMCZone || (nearestSMCZone && nearestSMCZone.distance < atr),
        desc:  inSMCZone ? `Price dalam SMC zone` : (nearestSMCZone ? `Dekat zone ${nearestSMCZone.zone.type}` : "Tidak ada zone terdekat"),
      },
    ];

    const confidence = calcConfidence(conditions);
    const metCount   = conditions.filter(c => c.met).length;
    const reasons    = conditions.filter(c => c.met).map(c => c.desc);

    // Wajib minimal 8 dari 14 kondisi terpenuhi
    if (metCount < 8 || !meetsMinConfidence(confidence)) {
      return noTrade(
        `LONG tidak cukup konfirmasi (${metCount}/14). Kondisi tidak memenuhi threshold.`,
        buildIndicators(rsi, stochK, stochD, ema9, ema21, ema50, vwap, adx, macdHist, bbWidth, bbPctB, volume, pattern, hv, atr)
      );
    }

    const stopLoss  = calculateDynamicSL("LONG", price, atr, swingLow);
    const { tp1, tp2, tp3, risk } = calculateTPLevels("LONG", price, stopLoss);
    const trendBias = htfTrend === "BULLISH" ? "BULLISH STRONG" : (mtfTrend === "BULLISH" ? "BULLISH" : "BULLISH WEAK");

    return {
      signal:      "LONG",
      entryPrice:  fmt(price),
      stopLoss,
      tp1, tp2, tp3,
      risk:        fmt(risk),
      rsi:         fmt(rsi),
      stochK:      fmt(stochK),
      stochD:      fmt(stochD),
      ema9:        fmt(ema9),
      ema21:       fmt(ema21),
      ema50:       fmt(ema50),
      vwap:        fmt(vwap),
      macdHist:    fmt(macdHist, 4),
      bbUpper:     fmt(bbUpper),
      bbLower:     fmt(bbLower),
      bbWidth:     fmt(bbWidth, 3),
      adx:         fmt(adx.adx),
      plusDI:      fmt(adx.plusDI),
      minusDI:     fmt(adx.minusDI),
      atr:         fmt(atr),
      volume:      volume,
      pattern:     pattern,
      htfTrend,
      mtfTrend,
      trendBias,
      confidence,
      conditionsMet:  metCount,
      conditionsTotal: conditions.length,
      crossoverCandlesAgo: crossover.candlesAgo,
      reasons,
      swingLow:    fmt(swingLow),
      swingHigh:   fmt(swingHigh),
      roundSupport,
      roundResistance,
      historicalVol: hv,
      // SMC Integration
      smc: {
        swings: smcAnalysis.swings.slice(-5).map(s => ({ type: s.type, price: fmt(s.price), strength: fmt(s.strength) })),
        bosTriggered: smcAnalysis.bos.triggered,
        fvgCount: smcAnalysis.fvgs.length,
        obExists: smcAnalysis.ob !== null,
        zones: smcZones.slice(0, 3).map(z => ({
          type: z.type,
          top: fmt(z.topPrice),
          bottom: fmt(z.bottomPrice),
          size: fmt(Math.abs(z.topPrice - z.bottomPrice)),
        })),
        inZone: inSMCZone,
        nearestZoneDistance: nearestSMCZone ? fmt(nearestSMCZone.distance) : null,
      },
      time: candle.time || new Date().toISOString(),
    };
  }

  // ──────────────────────────────────────────────────────────
  //  SHORT SETUP EVALUATION
  // ──────────────────────────────────────────────────────────
  if (crossover.type === "bearish" && crossover.candlesAgo <= config.MAX_CROSSOVER_CANDLES_AGO) {

    const conditions = [
      {
        label: "RSI Overbought/Exiting",
        met:   rsi >= config.RSI_OVERBOUGHT_EXIT,
        desc:  `RSI ${fmt(rsi)} ≥ ${config.RSI_OVERBOUGHT_EXIT}`,
      },
      {
        label: "Stochastic RSI Overbought",
        met:   stochK !== null && stochK >= config.STOCH_OVERBOUGHT - 10,
        desc:  `StochRSI K: ${fmt(stochK)}`,
      },
      {
        label: "Stochastic K cross D bearish",
        met:   stochK !== null && stochKPrev !== null && stochK < stochD && stochKPrev >= stochD,
        desc:  "StochRSI K cross D ke bawah",
      },
      {
        label: "Price below EMA9 & EMA21",
        met:   price < ema9 && price < ema21,
        desc:  `Close ${fmt(price)} < EMA9 ${fmt(ema9)} & EMA21 ${fmt(ema21)}`,
      },
      {
        label: "Price below VWAP",
        met:   vwap !== null && price < vwap,
        desc:  `Close ${fmt(price)} < VWAP ${fmt(vwap)}`,
      },
      {
        label: "RSI Moving Down",
        met:   rsiPrev !== null && rsi < rsiPrev,
        desc:  `RSI turun dari ${fmt(rsiPrev)} → ${fmt(rsi)}`,
      },
      {
        label: "MACD Histogram Bearish",
        met:   macdHist !== null && macdHistPrev !== null && macdHist < macdHistPrev && macdHist < 0,
        desc:  `MACD hist ${fmt(macdHist, 3)} turun`,
      },
      {
        label: "Price near/at BB Upper",
        met:   bbPctB !== null && bbPctB >= 0.7,
        desc:  `%B ${fmt(bbPctB, 2)} (dekat upper band)`,
      },
      {
        label: "Volume Konfirmasi",
        met:   volume.isAboveAvg,
        desc:  `Volume ratio: ${volume.ratio}x avg`,
      },
      {
        label: "Candlestick Pattern Bearish",
        met:   pattern.bias === "bearish",
        desc:  pattern.pattern ? `Pattern: ${pattern.pattern}` : "Tidak ada pattern",
      },
      {
        label: "MTF Trend Alignment",
        met:   mtfTrend !== "BULLISH",
        desc:  `MTF (15M): ${mtfTrend}`,
      },
      {
        label: "HTF Trend Alignment",
        met:   htfTrend !== "BULLISH",
        desc:  `HTF (1H): ${htfTrend}`,
      },
      {
        label: "ADX Trending",
        met:   isTrending,
        desc:  `ADX: ${fmt(adx.adx)}`,
      },
      {
        label: "Not Near Support",
        met:   !nearSupport,
        desc:  nearSupport ? `⚠️ Dekat support ${roundSupport}` : "Aman dari support",
      },
      {
        label: "SMC Zone Alignment (OB/FVG)",
        met:   inSMCZone || (nearestSMCZone && nearestSMCZone.distance < atr),
        desc:  inSMCZone ? `Price dalam SMC zone` : (nearestSMCZone ? `Dekat zone ${nearestSMCZone.zone.type}` : "Tidak ada zone terdekat"),
      },
    ];

    const confidence = calcConfidence(conditions);
    const metCount   = conditions.filter(c => c.met).length;
    const reasons    = conditions.filter(c => c.met).map(c => c.desc);

    if (metCount < 8 || !meetsMinConfidence(confidence)) {
      return noTrade(
        `SHORT tidak cukup konfirmasi (${metCount}/14). Kondisi tidak memenuhi threshold.`,
        buildIndicators(rsi, stochK, stochD, ema9, ema21, ema50, vwap, adx, macdHist, bbWidth, bbPctB, volume, pattern, hv, atr)
      );
    }

    const stopLoss  = calculateDynamicSL("SHORT", price, atr, swingHigh);
    const { tp1, tp2, tp3, risk } = calculateTPLevels("SHORT", price, stopLoss);
    const trendBias = htfTrend === "BEARISH" ? "BEARISH STRONG" : (mtfTrend === "BEARISH" ? "BEARISH" : "BEARISH WEAK");

    return {
      signal:      "SHORT",
      entryPrice:  fmt(price),
      stopLoss,
      tp1, tp2, tp3,
      risk:        fmt(risk),
      rsi:         fmt(rsi),
      stochK:      fmt(stochK),
      stochD:      fmt(stochD),
      ema9:        fmt(ema9),
      ema21:       fmt(ema21),
      ema50:       fmt(ema50),
      vwap:        fmt(vwap),
      macdHist:    fmt(macdHist, 4),
      bbUpper:     fmt(bbUpper),
      bbLower:     fmt(bbLower),
      bbWidth:     fmt(bbWidth, 3),
      adx:         fmt(adx.adx),
      plusDI:      fmt(adx.plusDI),
      minusDI:     fmt(adx.minusDI),
      atr:         fmt(atr),
      volume:      volume,
      pattern:     pattern,
      htfTrend,
      mtfTrend,
      trendBias,
      confidence,
      conditionsMet:  metCount,
      conditionsTotal: conditions.length,
      crossoverCandlesAgo: crossover.candlesAgo,
      reasons,
      swingLow:    fmt(swingLow),
      swingHigh:   fmt(swingHigh),
      roundSupport,
      roundResistance,
      historicalVol: hv,
      // SMC Integration - SHORT variant
      smc: {
        swings: smcAnalysis.swings.slice(-5).map(s => ({ type: s.type, price: fmt(s.price), strength: fmt(s.strength) })),
        bosTriggered: smcAnalysis.bos.triggered,
        fvgCount: smcAnalysis.fvgs.length,
        obExists: smcAnalysis.ob !== null,
        zones: smcZones.slice(0, 3).map(z => ({
          type: z.type,
          top: fmt(z.topPrice),
          bottom: fmt(z.bottomPrice),
          size: fmt(Math.abs(z.topPrice - z.bottomPrice)),
        })),
        inZone: inSMCZone,
        nearestZoneDistance: nearestSMCZone ? fmt(nearestSMCZone.distance) : null,
      },
      time: candle.time || new Date().toISOString(),
    };
  }

  // ── Tidak ada crossover valid ──────────────────────────────
  return noTrade(
    crossover.type === null
      ? "Tidak ada EMA crossover dalam batas waktu yang ditentukan."
      : `Crossover ${crossover.type} terjadi ${crossover.candlesAgo} candle lalu (terlalu lama).`,
    buildIndicators(rsi, stochK, stochD, ema9, ema21, ema50, vwap, adx, macdHist, bbWidth, bbPctB, volume, pattern, hv, atr)
  );
}

// ──────────────────────────────────────────────────────────────
//  HELPERS
// ──────────────────────────────────────────────────────────────

function buildIndicators(rsi, stochK, stochD, ema9, ema21, ema50, vwap, adx, macdHist, bbWidth, bbPctB, volume, pattern, hv, atr) {
  return {
    rsi: fmt(rsi), stochK: fmt(stochK), stochD: fmt(stochD),
    ema9: fmt(ema9), ema21: fmt(ema21), ema50: fmt(ema50),
    vwap: fmt(vwap), adx: fmt(adx?.adx), plusDI: fmt(adx?.plusDI), minusDI: fmt(adx?.minusDI),
    macdHist: fmt(macdHist, 4), bbWidth: fmt(bbWidth, 3), bbPctB: fmt(bbPctB, 2),
    volume, pattern, historicalVol: hv, atr: fmt(atr),
  };
}

function noTrade(reason, indicators) {
  return {
    signal:  "NO_TRADE",
    reason,
    time:    new Date().toISOString(),
    ...indicators,
  };
}

module.exports = { analyzeSignal, analyzeHTFTrend };
