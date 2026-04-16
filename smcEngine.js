// ================================================================
// smcEngine.js — Smart Money Concept Engine v1.0
// Fair Value Gaps (FVG) | Order Blocks (OB) | Swing Detection
// ================================================================

const {
  findSwingsDetailed,
  detectBOS,
  detectChoCh,
} = require("./indicators");

// ──────────────────────────────────────────────────────────────
//  FAIR VALUE GAP (FVG) DETECTION
// ──────────────────────────────────────────────────────────────
/**
 * Detect Fair Value Gaps
 * 
 * Pattern 3 candle:
 * - Bullish FVG: Low[i] > High[i-2]  (gap ke atas)
 * - Bearish FVG: High[i] < Low[i-2]  (gap ke bawah)
 * 
 * @param {object[]} candles - Array candle dengan {high, low, close, time}
 * @returns {object[]} Array FVGs dengan {type, topPrice, bottomPrice, startIndex, endIndex, strength}
 */
function detectFVG(candles) {
  const fvgs = [];
  
  if (candles.length < 3) return fvgs;

  // Iterasi mulai candle ke-2 (i=2) karena butuh i-2, i-1, i
  for (let i = 2; i < candles.length; i++) {
    const c2 = candles[i - 2]; // 2 candle sebelumnya
    const c1 = candles[i - 1]; // 1 candle sebelumnya
    const c0 = candles[i];     // current candle

    // ── BULLISH FVG (Low[i] > High[i-2]) ──────────
    // Gap terbentuk antara High[i-2] dan Low[i]
    if (c0.low > c2.high) {
      const fvgSize = c0.low - c2.high;
      fvgs.push({
        type: "BULLISH_FVG",
        topPrice: c0.low,           // Batas atas gap
        bottomPrice: c2.high,       // Batas bawah gap
        gapSize: parseFloat(fvgSize.toFixed(2)),
        startIndex: i - 2,
        endIndex: i,
        startTime: c2.time,
        endTime: c0.time,
        originated: "bullish",      // Terbentuk dari arah bullish
        strength: parseFloat((fvgSize / c2.low * 100).toFixed(2)), // % dari candle awal
      });
    }

    // ── BEARISH FVG (High[i] < Low[i-2]) ─────────
    // Gap terbentuk antara Low[i-2] dan High[i]
    if (c0.high < c2.low) {
      const fvgSize = c2.low - c0.high;
      fvgs.push({
        type: "BEARISH_FVG",
        topPrice: c2.low,           // Batas atas gap
        bottomPrice: c0.high,       // Batas bawah gap
        gapSize: parseFloat(fvgSize.toFixed(2)),
        startIndex: i - 2,
        endIndex: i,
        startTime: c2.time,
        endTime: c0.time,
        originated: "bearish",      // Terbentuk dari arah bearish
        strength: parseFloat((fvgSize / c2.low * 100).toFixed(2)),
      });
    }
  }

  return fvgs;
}

// ──────────────────────────────────────────────────────────────
//  ORDER BLOCK (OB) DETECTION
// ──────────────────────────────────────────────────────────────
/**
 * Detect Order Blocks
 * 
 * OB adalah candle terakhir dengan arah berlawanan SEBELUM BOS
 * - Bullish OB: Candle bearish terakhir sebelum BOS bullish
 * - Bearish OB: Candle bullish terakhir sebelum BOS bearish
 * 
 * @param {object[]} candles - Array candle
 * @param {object} bosSignal - Hasil dari detectBOS()
 * @param {number} lookbackCandles - Berapa candle ke belakang untuk cari OB (default: 10)
 * @returns {object} Order block terdeteksi
 */
function detectOrderBlock(candles, bosSignal, lookbackCandles = 10) {
  if (!bosSignal.triggered) {
    return null;
  }

  const bosIndex = bosSignal.boSIndex;
  const bosType = bosSignal.type;
  
  // Tentukan lookback range
  const startIdx = Math.max(0, bosIndex - lookbackCandles);
  const searchRange = candles.slice(startIdx, bosIndex);

  if (searchRange.length === 0) return null;

  // ── BULLISH OB ───────────────────────────────────
  if (bosType === "BULLISH_BOS") {
    // Cari candle bearish (close < open) terakhir sebelum BOS
    for (let i = searchRange.length - 1; i >= 0; i--) {
      const candle = searchRange[i];
      if (candle.close < candle.open) {
        // OB = range dari candle bearish ini
        return {
          type: "BULLISH_OB",
          topPrice: candle.open,           // Batas atas (open bearish candle)
          bottomPrice: candle.close,       // Batas bawah (close bearish candle)
          obSize: candle.open - candle.close,
          candleIndex: startIdx + i,
          candleTime: candle.time,
          bosIndex: bosIndex,
          bosTime: bosSignal.boSTime,
          mitigated: false,                // Belum pernah disentuh
          touchCount: 0,
        };
      }
    }
  }

  // ── BEARISH OB ───────────────────────────────────
  if (bosType === "BEARISH_BOS") {
    // Cari candle bullish (close > open) terakhir sebelum BOS
    for (let i = searchRange.length - 1; i >= 0; i--) {
      const candle = searchRange[i];
      if (candle.close > candle.open) {
        // OB = range dari candle bullish ini
        return {
          type: "BEARISH_OB",
          topPrice: candle.close,          // Batas atas (close bullish candle)
          bottomPrice: candle.open,        // Batas bawah (open bullish candle)
          obSize: candle.close - candle.open,
          candleIndex: startIdx + i,
          candleTime: candle.time,
          bosIndex: bosIndex,
          bosTime: bosSignal.boSTime,
          mitigated: false,                // Belum pernah disentuh
          touchCount: 0,
        };
      }
    }
  }

  return null;
}

// ──────────────────────────────────────────────────────────────
//  LIQUIDITY ZONE MANAGER
// ──────────────────────────────────────────────────────────────
/**
 * Kelola semua zona likuiditas (FVG + OB) dan track status mitigasi
 */
class LiquidityZoneManager {
  constructor() {
    this.zones = [];      // Array semua zona aktif
    this.zoneHistory = []; // History zona yang sudah mitigated
    this.currentTrend = "NEUTRAL"; // UP, DOWN, NEUTRAL
  }

  /**
   * Tambah zone baru (FVG atau OB)
   */
  addZone(zone) {
    if (!zone) return;
    
    zone.createdAt = new Date().toISOString();
    zone.mitigated = false;
    zone.touchCount = 0;
    zone.id = `${zone.type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    this.zones.push(zone);
  }

  /**
   * Update trend berdasarkan struktur terbaru
   */
  updateTrend(trendFromAnalysis) {
    this.currentTrend = trendFromAnalysis;
  }

  /**
   * Check zona mana yang sedang di-tap oleh harga
   */
  checkZonesTouch(currentPrice) {
    const touchedZones = [];
    
    for (const zone of this.zones) {
      if (zone.mitigated) continue; // Skip zona yang sudah mitigated
      
      // Cek apakah price dalam range zona
      const minPrice = Math.min(zone.topPrice, zone.bottomPrice);
      const maxPrice = Math.max(zone.topPrice, zone.bottomPrice);
      
      if (currentPrice >= minPrice && currentPrice <= maxPrice) {
        zone.touchCount++;
        touchedZones.push({
          ...zone,
          touchedPrice: currentPrice,
          isNewTouch: zone.touchCount === 1, // First touch (unmitigated)
        });

        // Jika zona sudah disentuh, mark sebagai mitigated
        if (zone.touchCount > 0) {
          zone.mitigated = true;
          this.zoneHistory.push({ ...zone, mitigatedAt: new Date().toISOString() });
        }
      }
    }

    return touchedZones;
  }

  /**
   * Get semua zona aktif yang belum mitigated
   */
  getUnmitigatedZones() {
    return this.zones.filter(z => !z.mitigated);
  }

  /**
   * Get zone terdekat dengan harga current
   */
  getNearestZone(currentPrice) {
    const active = this.getUnmitigatedZones();
    if (active.length === 0) return null;

    let nearest = active[0];
    let minDistance = Math.abs(
      currentPrice - (nearest.topPrice + nearest.bottomPrice) / 2
    );

    for (let i = 1; i < active.length; i++) {
      const midPrice = (active[i].topPrice + active[i].bottomPrice) / 2;
      const distance = Math.abs(currentPrice - midPrice);
      if (distance < minDistance) {
        minDistance = distance;
        nearest = active[i];
      }
    }

    return { zone: nearest, distance: minDistance };
  }

  /**
   * Clear zona yang terlalu lama tidak tersentuh
   */
  pruneOldZones(maxAgeCandles = 200) {
    // Implementasi bisa ditambah untuk remove zona yang expired
    // Based on candle count atau Age
  }

  /**
   * Get status summary
   */
  getStatus() {
    return {
      totalZones: this.zones.length,
      unmitigatedZones: this.getUnmitigatedZones().length,
      mitigatedZones: this.zoneHistory.length,
      currentTrend: this.currentTrend,
      activeZones: this.getUnmitigatedZones(),
    };
  }
}

// ──────────────────────────────────────────────────────────────
//  SMC ENGINE MAIN
// ──────────────────────────────────────────────────────────────
/**
 * Main engine: Analyze candles dan generate SMC signals
 */
function analyzeSMC(candles) {
  const result = {
    swings: [],
    bos: { triggered: false },
    choch: { detected: false },
    fvgs: [],
    ob: null,
    zones: [],
    signal: "NONE", // "BUY" | "SELL" | "NONE"
    confidence: 0,
  };

  // Step 1: Detect swings
  result.swings = findSwingsDetailed(candles, 2); // Using 5-bar fractal

  // Step 2: Detect BOS
  result.bos = detectBOS(candles, result.swings);

  // Step 3: Detect BOS-triggered FVGs
  if (result.bos.triggered) {
    // Cari FVGs dalam 30 candle sebelum BOS
    const bosIdx = result.bos.boSIndex;
    const lookbackRange = candles.slice(Math.max(0, bosIdx - 30), bosIdx + 1);
    result.fvgs = detectFVG(lookbackRange).map(fvg => ({
      ...fvg,
      globalIndex: Math.max(0, bosIdx - 30) + fvg.startIndex,
    }));

    // Detect OB
    result.ob = detectOrderBlock(candles, result.bos, 15);
  }

  // Step 4: Combine zones
  result.zones = [];
  if (result.ob) result.zones.push(result.ob);
  result.fvgs.forEach(fvg => result.zones.push(fvg));

  // Step 5: Simple signaling
  if (result.zones.length > 0) {
    const current = candles[candles.length - 1];
    for (const zone of result.zones) {
      const minPrice = Math.min(zone.topPrice, zone.bottomPrice);
      const maxPrice = Math.max(zone.topPrice, zone.bottomPrice);

      if (current.close >= minPrice && current.close <= maxPrice) {
        if (zone.type.includes("BULLISH")) {
          result.signal = "BUY_AT_ZONE";
          result.confidence = Math.min(100, result.zones.length * 25);
        } else if (zone.type.includes("BEARISH")) {
          result.signal = "SELL_AT_ZONE";
          result.confidence = Math.min(100, result.zones.length * 25);
        }
        break;
      }
    }
  }

  return result;
}

module.exports = {
  detectFVG,
  detectOrderBlock,
  LiquidityZoneManager,
  analyzeSMC,
};
