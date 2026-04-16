// ================================================================
// indicators.js — Semua kalkulasi indikator teknikal
// RSI, Stochastic RSI, EMA, MACD, Bollinger Bands,
// VWAP, ADX, ATR, Candlestick Patterns, Volume Analysis
// ================================================================

// ──────────────────────────────────────────────────────────────
//  UTILITY
// ──────────────────────────────────────────────────────────────

function mean(arr) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stdDev(arr) {
  const avg = mean(arr);
  const variance = arr.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / arr.length;
  return Math.sqrt(variance);
}

// ──────────────────────────────────────────────────────────────
//  EMA — Exponential Moving Average
// ──────────────────────────────────────────────────────────────
function calculateEMA(prices, period) {
  if (prices.length < period) return [];
  const k = 2 / (period + 1);
  const result = new Array(period - 1).fill(null);
  let seed = mean(prices.slice(0, period));
  result.push(seed);
  for (let i = period; i < prices.length; i++) {
    result.push(prices[i] * k + result[result.length - 1] * (1 - k));
  }
  return result;
}

// ──────────────────────────────────────────────────────────────
//  RSI — Relative Strength Index (Wilder's smoothing)
// ──────────────────────────────────────────────────────────────
function calculateRSI(prices, period = 14) {
  if (prices.length < period + 1) return [];
  const gains = [], losses = [];
  for (let i = 1; i < prices.length; i++) {
    const d = prices[i] - prices[i - 1];
    gains.push(d > 0 ? d : 0);
    losses.push(d < 0 ? Math.abs(d) : 0);
  }
  const result = new Array(period).fill(null);
  let avgGain = mean(gains.slice(0, period));
  let avgLoss = mean(losses.slice(0, period));
  result.push(100 - 100 / (1 + (avgLoss === 0 ? Infinity : avgGain / avgLoss)));
  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
    result.push(100 - 100 / (1 + (avgLoss === 0 ? 100 : avgGain / avgLoss)));
  }
  return result;
}

// ──────────────────────────────────────────────────────────────
//  STOCHASTIC RSI
// ──────────────────────────────────────────────────────────────
function calculateStochasticRSI(prices, rsiPeriod = 14, stochPeriod = 14, kPeriod = 3, dPeriod = 3) {
  const rsiArr = calculateRSI(prices, rsiPeriod);
  const validRSI = rsiArr.filter(v => v !== null);
  if (validRSI.length < stochPeriod) return { k: [], d: [] };

  const stochK = [];
  for (let i = stochPeriod - 1; i < validRSI.length; i++) {
    const window = validRSI.slice(i - stochPeriod + 1, i + 1);
    const minRSI = Math.min(...window);
    const maxRSI = Math.max(...window);
    const diff = maxRSI - minRSI;
    stochK.push(diff === 0 ? 50 : ((validRSI[i] - minRSI) / diff) * 100);
  }

  // Smooth K
  const smoothK = calculateSMA(stochK, kPeriod);
  // D = SMA of smoothed K
  const smoothD = calculateSMA(smoothK.filter(v => v !== null), dPeriod);

  return { k: smoothK, d: smoothD };
}

// ──────────────────────────────────────────────────────────────
//  SMA — Simple Moving Average
// ──────────────────────────────────────────────────────────────
function calculateSMA(prices, period) {
  const result = new Array(period - 1).fill(null);
  for (let i = period - 1; i < prices.length; i++) {
    result.push(mean(prices.slice(i - period + 1, i + 1)));
  }
  return result;
}

// ──────────────────────────────────────────────────────────────
//  MACD — Moving Average Convergence Divergence
// ──────────────────────────────────────────────────────────────
function calculateMACD(prices, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
  const emaFast = calculateEMA(prices, fastPeriod);
  const emaSlow = calculateEMA(prices, slowPeriod);

  const macdLine = [];
  for (let i = 0; i < prices.length; i++) {
    if (emaFast[i] === null || emaSlow[i] === null) {
      macdLine.push(null);
    } else {
      macdLine.push(emaFast[i] - emaSlow[i]);
    }
  }

  const validMACD = macdLine.filter(v => v !== null);
  const signalEMA = calculateEMA(validMACD, signalPeriod);

  // Align signal ke panjang penuh
  const nullPad = macdLine.filter(v => v === null).length;
  const signalLine = new Array(nullPad).fill(null).concat(
    new Array(signalPeriod - 1).fill(null).concat(
      signalEMA.slice(signalPeriod - 1)
    )
  );

  const histogram = macdLine.map((m, i) => {
    if (m === null || signalLine[i] === null) return null;
    return m - signalLine[i];
  });

  return { macdLine, signalLine, histogram };
}

// ──────────────────────────────────────────────────────────────
//  BOLLINGER BANDS
// ──────────────────────────────────────────────────────────────
function calculateBollingerBands(prices, period = 20, multiplier = 2.0) {
  const upper = [], middle = [], lower = [], bandwidth = [], percentB = [];

  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      upper.push(null); middle.push(null); lower.push(null);
      bandwidth.push(null); percentB.push(null);
      continue;
    }
    const slice = prices.slice(i - period + 1, i + 1);
    const sma = mean(slice);
    const sd = stdDev(slice);
    const u = sma + multiplier * sd;
    const l = sma - multiplier * sd;
    upper.push(u);
    middle.push(sma);
    lower.push(l);
    bandwidth.push((u - l) / sma * 100); // BB Width %
    percentB.push((prices[i] - l) / (u - l)); // %B: 0=lower, 1=upper
  }

  return { upper, middle, lower, bandwidth, percentB };
}

// ──────────────────────────────────────────────────────────────
//  VWAP — Volume Weighted Average Price
// ──────────────────────────────────────────────────────────────
function calculateVWAP(candles) {
  // Reset per hari (gunakan semua candle yang diberikan sebagai satu sesi)
  let cumTPV = 0, cumVol = 0;
  const vwapArr = [];

  for (const c of candles) {
    const typicalPrice = (c.high + c.low + c.close) / 3;
    const vol = c.volume || 1;
    cumTPV += typicalPrice * vol;
    cumVol += vol;
    vwapArr.push(cumVol === 0 ? typicalPrice : cumTPV / cumVol);
  }

  return vwapArr;
}

// ──────────────────────────────────────────────────────────────
//  ATR — Average True Range
// ──────────────────────────────────────────────────────────────
function calculateATR(candles, period = 14) {
  if (candles.length < period + 1) return { atrArr: [], atr: 0 };
  const tr = [];
  for (let i = 1; i < candles.length; i++) {
    const { high, low } = candles[i];
    const prevClose = candles[i - 1].close;
    tr.push(Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose)));
  }
  const atrArr = [null];
  let atr = mean(tr.slice(0, period));
  atrArr.push(atr);
  for (let i = period; i < tr.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    atrArr.push(atr);
  }
  return { atrArr, atr };
}

// ──────────────────────────────────────────────────────────────
//  ADX — Average Directional Index (trend strength)
// ──────────────────────────────────────────────────────────────
function calculateADX(candles, period = 14) {
  if (candles.length < period * 2) return { adx: 0, plusDI: 0, minusDI: 0 };

  const trArr = [], plusDMArr = [], minusDMArr = [];

  for (let i = 1; i < candles.length; i++) {
    const curr = candles[i], prev = candles[i - 1];
    const highDiff = curr.high - prev.high;
    const lowDiff  = prev.low - curr.low;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    );
    trArr.push(tr);
    plusDMArr.push(highDiff > lowDiff && highDiff > 0 ? highDiff : 0);
    minusDMArr.push(lowDiff > highDiff && lowDiff > 0 ? lowDiff : 0);
  }

  // Wilder's smoothing
  const smooth = (arr, p) => {
    let s = arr.slice(0, p).reduce((a, b) => a + b, 0);
    const result = [s];
    for (let i = p; i < arr.length; i++) {
      s = s - s / p + arr[i];
      result.push(s);
    }
    return result;
  };

  const smTR   = smooth(trArr, period);
  const smPDM  = smooth(plusDMArr, period);
  const smMDM  = smooth(minusDMArr, period);

  const dxArr = [];
  for (let i = 0; i < smTR.length; i++) {
    const pdi = smTR[i] === 0 ? 0 : (smPDM[i] / smTR[i]) * 100;
    const mdi = smTR[i] === 0 ? 0 : (smMDM[i] / smTR[i]) * 100;
    const sum = pdi + mdi;
    dxArr.push(sum === 0 ? 0 : (Math.abs(pdi - mdi) / sum) * 100);
  }

  // ADX = EMA of DX
  const adxArr = calculateEMA(dxArr, period);
  const adx    = adxArr[adxArr.length - 1] || 0;
  const lastIdx = smTR.length - 1;
  const plusDI  = smTR[lastIdx] === 0 ? 0 : (smPDM[lastIdx] / smTR[lastIdx]) * 100;
  const minusDI = smTR[lastIdx] === 0 ? 0 : (smMDM[lastIdx] / smTR[lastIdx]) * 100;

  return { adx: adx || 0, plusDI, minusDI };
}

// ──────────────────────────────────────────────────────────────
//  VOLUME ANALYSIS
// ──────────────────────────────────────────────────────────────
function analyzeVolume(candles, period = 20) {
  const volumes = candles.map(c => c.volume || 0);
  const recent  = volumes[volumes.length - 1];
  const avgVol  = mean(volumes.slice(-period - 1, -1));
  const ratio   = avgVol === 0 ? 1 : recent / avgVol;
  return {
    currentVolume: recent,
    avgVolume:     avgVol,
    ratio:         parseFloat(ratio.toFixed(2)),
    isAboveAvg:    ratio >= 1.2,
    isSpike:       ratio >= 2.0,
  };
}

// ──────────────────────────────────────────────────────────────
//  EMA CROSSOVER DETECTION
// ──────────────────────────────────────────────────────────────
function detectCrossover(emaFast, emaSlow, maxLookback = 5) {
  const len = Math.min(emaFast.length, emaSlow.length);
  for (let i = 1; i <= maxLookback; i++) {
    const idx = len - i, prev = idx - 1;
    if (prev < 0) break;
    const [cf, cs, pf, ps] = [emaFast[idx], emaSlow[idx], emaFast[prev], emaSlow[prev]];
    if ([cf, cs, pf, ps].some(v => v === null)) continue;
    if (pf <= ps && cf > cs) return { type: "bullish", candlesAgo: i - 1 };
    if (pf >= ps && cf < cs) return { type: "bearish", candlesAgo: i - 1 };
  }
  return { type: null, candlesAgo: -1 };
}

// ──────────────────────────────────────────────────────────────
//  CANDLESTICK PATTERN DETECTION
// ──────────────────────────────────────────────────────────────
function detectCandlestickPattern(candles) {
  const len   = candles.length;
  if (len < 3) return { pattern: null, bias: null };

  const c0 = candles[len - 1]; // current (latest)
  const c1 = candles[len - 2]; // previous
  const c2 = candles[len - 3]; // two ago

  const body0  = Math.abs(c0.close - c0.open);
  const range0 = c0.high - c0.low;
  const body1  = Math.abs(c1.close - c1.open);
  const range1 = c1.high - c1.low;

  const upperWick0 = c0.high - Math.max(c0.open, c0.close);
  const lowerWick0 = Math.min(c0.open, c0.close) - c0.low;
  const isBull0    = c0.close > c0.open;
  const isBear0    = c0.close < c0.open;
  const isBull1    = c1.close > c1.open;
  const isBear1    = c1.close < c1.open;

  const patterns = [];

  // ── Hammer (bullish) ───────────────────────────────────────
  if (isBull0 && lowerWick0 >= body0 * 2 && upperWick0 <= body0 * 0.5) {
    patterns.push({ pattern: "Hammer", bias: "bullish", strength: 2 });
  }

  // ── Shooting Star (bearish) ────────────────────────────────
  if (isBear0 && upperWick0 >= body0 * 2 && lowerWick0 <= body0 * 0.5) {
    patterns.push({ pattern: "ShootingStar", bias: "bearish", strength: 2 });
  }

  // ── Pin Bar Bullish ────────────────────────────────────────
  if (lowerWick0 >= range0 * 0.6 && body0 <= range0 * 0.3) {
    patterns.push({ pattern: "PinBarBullish", bias: "bullish", strength: 3 });
  }

  // ── Pin Bar Bearish ────────────────────────────────────────
  if (upperWick0 >= range0 * 0.6 && body0 <= range0 * 0.3) {
    patterns.push({ pattern: "PinBarBearish", bias: "bearish", strength: 3 });
  }

  // ── Bullish Engulfing ──────────────────────────────────────
  if (isBear1 && isBull0 && c0.open <= c1.close && c0.close >= c1.open) {
    patterns.push({ pattern: "BullishEngulfing", bias: "bullish", strength: 3 });
  }

  // ── Bearish Engulfing ──────────────────────────────────────
  if (isBull1 && isBear0 && c0.open >= c1.close && c0.close <= c1.open) {
    patterns.push({ pattern: "BearishEngulfing", bias: "bearish", strength: 3 });
  }

  // ── Doji ──────────────────────────────────────────────────
  if (body0 <= range0 * 0.1) {
    patterns.push({ pattern: "Doji", bias: "neutral", strength: 1 });
  }

  // ── Morning Star (bullish 3-candle) ───────────────────────
  if (isBear1 && body0 > range0 * 0.5 && isBull0 &&
      c0.close > (c2.open + c2.close) / 2) {
    patterns.push({ pattern: "MorningStar", bias: "bullish", strength: 4 });
  }

  // ── Evening Star (bearish 3-candle) ───────────────────────
  if (isBull1 && body0 > range0 * 0.5 && isBear0 &&
      c0.close < (c2.open + c2.close) / 2) {
    patterns.push({ pattern: "EveningStar", bias: "bearish", strength: 4 });
  }

  if (patterns.length === 0) return { pattern: null, bias: null, strength: 0 };

  // Ambil pattern dengan strength tertinggi
  patterns.sort((a, b) => b.strength - a.strength);
  return patterns[0];
}

// ──────────────────────────────────────────────────────────────
//  SWING HIGH / LOW
// ──────────────────────────────────────────────────────────────
function findSwingLow(candles, lookback = 15) {
  return Math.min(...candles.slice(-lookback).map(c => c.low));
}

function findSwingHigh(candles, lookback = 15) {
  return Math.max(...candles.slice(-lookback).map(c => c.high));
}

// ──────────────────────────────────────────────────────────────
//  SUPPORT & RESISTANCE — Round Numbers & Key Levels
// ──────────────────────────────────────────────────────────────
function findNearestRoundLevel(price, step = 50) {
  const lower = Math.floor(price / step) * step;
  const upper = lower + step;
  return { support: lower, resistance: upper };
}

function isNearKeyLevel(price, levelPrice, atr, tolerance = 1.5) {
  return Math.abs(price - levelPrice) <= atr * tolerance;
}

// ──────────────────────────────────────────────────────────────
//  HISTORICAL VOLATILITY
// ──────────────────────────────────────────────────────────────
function calculateHistoricalVolatility(closes, period = 20) {
  if (closes.length < period + 1) return 0;
  const returns = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push(Math.log(closes[i] / closes[i - 1]));
  }
  const recent  = returns.slice(-period);
  const hv      = stdDev(recent) * Math.sqrt(252 * 78); // 78 candles per day untuk 5m
  return parseFloat((hv * 100).toFixed(2));
}

module.exports = {
  calculateEMA,
  calculateRSI,
  calculateStochasticRSI,
  calculateSMA,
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
};
