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

// ══════════════════════════════════════════════════════════════
//  SMC — SMART MONEY CONCEPT FUNCTIONS
// ══════════════════════════════════════════════════════════════

// ──────────────────────────────────────────────────────────────
//  SWING DETECTION (Fractal 5-bar)
// ──────────────────────────────────────────────────────────────
/**
 * Detect swing highs dan swing lows menggunakan fraktal 5-bar logic
 * Swing High: n candles di kiri & kanan memiliki high lebih rendah
 * Swing Low: n candles di kiri & kanan memiliki low lebih tinggi
 * 
 * @param {object[]} candles - Array candle dengan {time, high, low, close}
 * @param {number} n - Jumlah candles di left & right untuk validasi (default: 2 = 5-bar fractal)
 * @returns {object[]} Array swings dengan {type, price, index, time, strength}
 */
function findSwingsDetailed(candles, n = 2) {
  const swings = [];
  
  if (candles.length < 2 * n + 1) {
    return swings; // Butuh minimal 5 candle untuk fraktal 5-bar
  }

  // Iterasi dari candle ke-n hingga sebelum n terakhir
  for (let i = n; i < candles.length - n; i++) {
    const current = candles[i];
    
    // ── CHECK SWING HIGH ──────────────────────────────
    const isSwingHigh = 
      current.high >= candles[i - 1].high &&
      current.high >= candles[i + 1].high &&
      current.high > Math.max(...candles.slice(i - n, i).map(c => c.high)) &&
      current.high > Math.max(...candles.slice(i + 1, i + n + 1).map(c => c.high));
    
    if (isSwingHigh) {
      const leftHighs = candles.slice(i - n, i).map(c => c.high);
      const rightHighs = candles.slice(i + 1, i + n + 1).map(c => c.high);
      const strength = current.high - Math.max(Math.max(...leftHighs), Math.max(...rightHighs));
      
      swings.push({
        type: "HIGH",
        price: current.high,
        index: i,
        time: current.time,
        strength: parseFloat(strength.toFixed(2)),
      });
    }

    // ── CHECK SWING LOW ───────────────────────────────
    const isSwingLow = 
      current.low <= candles[i - 1].low &&
      current.low <= candles[i + 1].low &&
      current.low < Math.min(...candles.slice(i - n, i).map(c => c.low)) &&
      current.low < Math.min(...candles.slice(i + 1, i + n + 1).map(c => c.low));
    
    if (isSwingLow) {
      const leftLows = candles.slice(i - n, i).map(c => c.low);
      const rightLows = candles.slice(i + 1, i + n + 1).map(c => c.low);
      const strength = Math.min(Math.min(...leftLows), Math.min(...rightLows)) - current.low;
      
      swings.push({
        type: "LOW",
        price: current.low,
        index: i,
        time: current.time,
        strength: parseFloat(strength.toFixed(2)),
      });
    }
  }

  return swings;
}

// ──────────────────────────────────────────────────────────────
//  BREAK OF STRUCTURE (BOS) DETECTION
// ──────────────────────────────────────────────────────────────
/**
 * Deteksi Break of Structure - saat harga (close body) menembus swing point
 * Bullish BOS: Close > Swing High terakhir (dalam uptrend)
 * Bearish BOS: Close < Swing Low terakhir (dalam downtrend)
 * 
 * @param {object[]} candles - Array candle
 * @param {object[]} swings - Array swings dari findSwingsDetailed()
 * @returns {object} {triggered, bosType, price, swingPrice, index, time}
 */
function detectBOS(candles, swings) {
  const current = candles[candles.length - 1];
  
  if (swings.length < 2) {
    return { triggered: false, type: null };
  }

  // Ambil 2 swing terakhir untuk menentukan trend
  const lastSwing = swings[swings.length - 1];
  const secondLastSwing = swings[swings.length - 2];

  // Pisahkan swings by type
  const highSwings = swings.filter(s => s.type === "HIGH");
  const lowSwings = swings.filter(s => s.type === "LOW");

  // ── BULLISH BOS ──────────────────────────────────
  if (lastSwing.type === "LOW" && highSwings.length > 0) {
    const lastHighSwing = highSwings[highSwings.length - 1];
    if (current.close > lastHighSwing.price) {
      return {
        triggered: true,
        type: "BULLISH_BOS",
        currentPrice: current.close,
        boSPrice: lastHighSwing.price,
        boSIndex: lastHighSwing.index,
        boSTime: lastHighSwing.time,
        currentIndex: candles.length - 1,
        currentTime: current.time,
      };
    }
  }

  // ── BEARISH BOS ──────────────────────────────────
  if (lastSwing.type === "HIGH" && lowSwings.length > 0) {
    const lastLowSwing = lowSwings[lowSwings.length - 1];
    if (current.close < lastLowSwing.price) {
      return {
        triggered: true,
        type: "BEARISH_BOS",
        currentPrice: current.close,
        boSPrice: lastLowSwing.price,
        boSIndex: lastLowSwing.index,
        boSTime: lastLowSwing.time,
        currentIndex: candles.length - 1,
        currentTime: current.time,
      };
    }
  }

  return { triggered: false, type: null };
}

// ──────────────────────────────────────────────────────────────
//  CHANGE OF CHARACTER (ChoCh) DETECTION
// ──────────────────────────────────────────────────────────────
/**
 * Deteksi Change of Character - saat tren berbalik
 * Terjadi setelah BOS -> swing baru terbentuk dengan arah berlawanan
 * 
 * @param {object[]} candles - Array candle
 * @param {object[]} swings - Array swings
 * @param {string} previousTrend - "UP" atau "DOWN"
 * @returns {object} {detected, newTrend, confirmingSwing}
 */
function detectChoCh(candles, swings, previousTrend) {
  if (swings.length < 3) {
    return { detected: false, newTrend: previousTrend };
  }

  const lastSwing = swings[swings.length - 1];
  const secondLast = swings[swings.length - 2];
  const thirdLast = swings[swings.length - 3];

  // ── UPTREND CHOCH (Berbalik jadi downtrend) ──────
  if (previousTrend === "UP" && lastSwing.type === "HIGH" && 
      secondLast.type === "LOW" && thirdLast.type === "HIGH") {
    // ChoCh confirmed jika low swing terbaru lebih rendah dari low sebelumnya
    if (secondLast.price < thirdLast.price && lastSwing.price > secondLast.price) {
      return {
        detected: true,
        newTrend: "DOWN",
        confirmingHighSwing: lastSwing,
        description: "ChoCh dari UP ke DOWN - High baru lebih rendah",
      };
    }
  }

  // ── DOWNTREND CHOCH (Berbalik jadi uptrend) ────────
  if (previousTrend === "DOWN" && lastSwing.type === "LOW" && 
      secondLast.type === "HIGH" && thirdLast.type === "LOW") {
    // ChoCh confirmed jika high swing terbaru lebih tinggi dari high sebelumnya
    if (secondLast.price > thirdLast.price && lastSwing.price < secondLast.price) {
      return {
        detected: true,
        newTrend: "UP",
        confirmingLowSwing: lastSwing,
        description: "ChoCh dari DOWN ke UP - Low baru lebih tinggi",
      };
    }
  }

  return { detected: false, newTrend: previousTrend };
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
  // New SMC functions
  findSwingsDetailed,
  detectBOS,
  detectChoCh,
};
