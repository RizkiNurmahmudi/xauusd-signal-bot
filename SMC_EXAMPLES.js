// ================================================================
// SMC_EXAMPLES.js — Contoh Penggunaan SMC Engine
// ================================================================

/**
 * CONTOH 1: Swing Detection Dasar
 */
function example1_swingDetection() {
  const { findSwingsDetailed } = require("./indicators");
  
  // Simulasi candle data
  const candles = [
    { open: 100, high: 102, low: 99, close: 101, time: "10:00" },
    { open: 101, high: 103, low: 100, close: 102, time: "10:05" },
    { open: 102, high: 105, low: 101, close: 104, time: "10:10" }, // Swing High?
    { open: 104, high: 104, low: 102, close: 103, time: "10:15" },
    { open: 103, high: 103, low: 100, close: 101, time: "10:20" }, // Swing Low?
  ];

  const swings = findSwingsDetailed(candles, 1);
  
  console.log("=== SWING DETECTION ===");
  console.log(`Total swings detected: ${swings.length}`);
  swings.forEach(swing => {
    console.log(`${swing.type} @ ${swing.price} (index: ${swing.index}, strength: ${swing.strength})`);
  });
  
  return swings;
}

/**
 * CONTOH 2: BOS & ChoCh Detection
 */
function example2_bosAndChoCh() {
  const { findSwingsDetailed, detectBOS, detectChoCh } = require("./indicators");
  
  // Mock candles dengan clear trend break
  const candles = [
    // Uptrend
    { open: 100, high: 101, low: 99, close: 100.5 },
    { open: 100.5, high: 102, low: 100, close: 101.5 },
    { open: 101.5, high: 103, low: 101, close: 102 }, // HIGH
    { open: 102, high: 102.5, low: 101.5, close: 102 },
    // BOS happens here
    { open: 102, high: 104, low: 101, close: 103.5 }, // CLOSE > Previous High = BULLISH BOS
  ];
  
  const swings = findSwingsDetailed(candles, 1);
  console.log("=== BOS DETECTION ===");
  
  const bos = detectBOS(candles, swings);
  if (bos.triggered) {
    console.log(`✅ ${bos.type} detected!`);
    console.log(`   Current Price: ${bos.currentPrice}`);
    console.log(`   BoS Level: ${bos.boSPrice}`);
    console.log(`   Move: ${(bos.currentPrice - bos.boSPrice).toFixed(4)} pips`);
  } else {
    console.log("❌ No BOS detected");
  }
  
  return { swings, bos };
}

/**
 * CONTOH 3: Fair Value Gap Detection
 */
function example3_fvgDetection() {
  const { detectFVG } = require("./smcEngine");
  
  // Simulasi gap
  const candles = [
    { open: 100, high: 102, low: 99, close: 101 },
    { open: 101, high: 103, low: 100, close: 102 },
    // Gap terbentuk
    { open: 105, high: 106, low: 104.5, close: 105.5 }, // Low > Prev High = Bullish FVG
  ];
  
  const fvgs = detectFVG(candles);
  
  console.log("=== FAIR VALUE GAP DETECTION ===");
  console.log(`FVGs found: ${fvgs.length}`);
  fvgs.forEach(fvg => {
    console.log(`${fvg.type}:`);
    console.log(`  Top: ${fvg.topPrice}, Bottom: ${fvg.bottomPrice}`);
    console.log(`  Size: ${fvg.gapSize} (${fvg.strength.toFixed(2)}%)`);
  });
  
  return fvgs;
}

/**
 * CONTOH 4: Order Block Detection
 */
function example4_orderBlockDetection() {
  const { findSwingsDetailed, detectBOS } = require("./indicators");
  const { detectOrderBlock } = require("./smcEngine");
  
  const candles = [
    // Bullish candles
    { open: 100, high: 101, low: 99.5, close: 100.8 },
    { open: 100.8, high: 102, low: 100, close: 101.5 },
    // Bearish block (inikah OB?)
    { open: 101.5, high: 101.8, low: 100.5, close: 100.6 }, // Candle bearish
    // Breakout
    { open: 100.6, high: 102.5, low: 100.2, close: 102 },   // CLOSE > High swing = BOS
  ];
  
  const swings = findSwingsDetailed(candles, 1);
  const bos = detectBOS(candles, swings);
  const ob = detectOrderBlock(candles, bos, 10);
  
  console.log("=== ORDER BLOCK DETECTION ===");
  if (ob) {
    console.log(`✅ ${ob.type} found`);
    console.log(`   Top: ${ob.topPrice}, Bottom: ${ob.bottomPrice}`);
    console.log(`   OB Size: ${ob.obSize}`);
    console.log(`   Related to BOS at: ${ob.bosTime}`);
  } else {
    console.log("❌ No Order Block detected");
  }
  
  return ob;
}

/**
 * CONTOH 5: Liquidity Zone Manager Usage
 */
function example5_zoneManager() {
  const { LiquidityZoneManager } = require("./smcEngine");
  
  const manager = new LiquidityZoneManager();
  
  // Tambah beberapa zones
  manager.addZone({
    type: "BULLISH_FVG",
    topPrice: 2345.80,
    bottomPrice: 2342.50,
    gapSize: 3.30,
    strength: 0.15,
  });
  
  manager.addZone({
    type: "BULLISH_OB",
    topPrice: 2343.50,
    bottomPrice: 2341.20,
    obSize: 2.30,
  });
  
  console.log("=== LIQUIDITY ZONE MANAGER ===");
  console.log("Initial Status:");
  console.log(manager.getStatus());
  
  // Simulasi price movement
  console.log("\n→ Price moves to 2343.00...");
  const touched = manager.checkZonesTouch(2343.00);
  
  console.log(`\nZones touched: ${touched.length}`);
  touched.forEach(z => {
    console.log(`  - ${z.type} (New touch: ${z.isNewTouch})`);
  });
  
  console.log("\nFinal Status:");
  console.log(manager.getStatus());
  
  return manager;
}

/**
 * CONTOH 6: Full SMC Analysis
 */
function example6_fullAnalysis() {
  const { analyzeSMC } = require("./smcEngine");
  
  // Real-like candle data
  const candles = [
    { open: 2340, high: 2342, low: 2339, close: 2341, time: "10:00", volume: 100 },
    { open: 2341, high: 2343, low: 2340, close: 2342, time: "10:05", volume: 110 },
    { open: 2342, high: 2345, low: 2341, close: 2344, time: "10:10", volume: 120 }, // Swing High
    { open: 2344, high: 2344, low: 2340, close: 2341, time: "10:15", volume: 95 },
    { open: 2341, high: 2342, low: 2335, close: 2336, time: "10:20", volume: 130 }, // Swing Low
    { open: 2336, high: 2347, low: 2335, close: 2346, time: "10:25", volume: 150 }, // BOS
  ];
  
  const result = analyzeSMC(candles);
  
  console.log("=== FULL SMC ANALYSIS ===");
  console.log(`Signal: ${result.signal}`);
  console.log(`Confidence: ${result.confidence}%`);
  console.log(`Swings detected: ${result.swings.length}`);
  console.log(`BOS triggered: ${result.bos.triggered}`);
  console.log(`FVGs found: ${result.fvgs.length}`);
  console.log(`Order Block: ${result.ob !== null ? "YES" : "NO"}`);
  console.log(`Total zones: ${result.zones.length}`);
  
  console.log("\nDetailed Results:");
  console.log(JSON.stringify(result, null, 2));
  
  return result;
}

/**
 * CONTOH 7: Integration dengan Signal Engine Output
 */
function example7_signalEngineIntegration() {
  console.log("=== SMC IN SIGNAL ENGINE ===");
  console.log(`
Ketika signalEngine.js menjalankan analyzeSignal():

1. Primary candles dianalisis dengan SMC
   const smcAnalysis = analyzeSMC(primaryCandles);
   
2. Zones diidentifikasi
   const smcZones = smcAnalysis.zones || [];
   
3. Di-check apakah price dalam zone
   const inSMCZone = smcZones.some(z => price in [z.topPrice, z.bottomPrice]);
   
4. Ditambah sebagai kondisi
   {
     label: "SMC Zone Alignment (OB/FVG)",
     met: inSMCZone || (nearestZone && distance < atr),
     desc: "Price dalam zone atau dekat dengan zone"
   }
   
5. Output signal include SMC data
   return {
     signal: "LONG",
     entryPrice: 2345.50,
     smc: {
       swings: [...],
       bosTriggered: true,
       zones: [
         { type: 'BULLISH_OB', top: 2343.5, bottom: 2341.2, size: 2.3 }
       ],
       inZone: true
     }
   }
  `);
}

/**
 * CONTOH 8: Real-World Scenario
 */
function example8_realWorldScenario() {
  console.log("=== REAL-WORLD SCENARIO: XAUUSD 1H ===");
  console.log(`
Scenario:
1. Tren bullish di 1H chart
   - EMA9 > EMA21 > EMA50
   - Swing High @ 2350.50
   
2. Price buat Swing Low @ 2340.20
   - Ini adalah struktur "Higher Low"
   
3. BOS triggered
   - Close > 2350.50 (previous Swing High)
   - Bullish BOS confirmed
   
4. SMC zones identified
   - Order Block: 2343.50 - 2341.20 (bearish candle sebelum BOS)
   - Fair Value Gap: 2345.80 - 2342.50 (gap saat BOS)
   
5. Entry strategy
   - Tunggu pull back ke OB zone (2343.50-2341.20)
   - Konfirmasi dengan 5M candlestick pattern (pin bar bullish)
   - Entry: 2342.00 (upper part of OB)
   - Stop Loss: 2340.50 (below Swing Low)
   - Target: 2347.00 (upper level)
   
6. Risk/Reward
   - Risk: 1.50 pips
   - Reward: 5.00 pips
   - R:R = 1:3.33 ✅ (Good setups only)
  `);
}

// ================================================================
// RUN EXAMPLES
// ================================================================

if (require.main === module) {
  console.log("📊 SMC ENGINE EXAMPLES\n");
  console.log("========================================\n");
  
  try {
    console.log("EXAMPLE 1: Swing Detection");
    console.log("─".repeat(40));
    example1_swingDetection();
    
    console.log("\n\nEXAMPLE 2: BOS & ChoCh");
    console.log("─".repeat(40));
    example2_bosAndChoCh();
    
    console.log("\n\nEXAMPLE 3: FVG Detection");
    console.log("─".repeat(40));
    example3_fvgDetection();
    
    console.log("\n\nEXAMPLE 4: Order Block");
    console.log("─".repeat(40));
    example4_orderBlockDetection();
    
    console.log("\n\nEXAMPLE 5: Zone Manager");
    console.log("─".repeat(40));
    example5_zoneManager();
    
    console.log("\n\nEXAMPLE 6: Full SMC Analysis");
    console.log("─".repeat(40));
    example6_fullAnalysis();
    
    console.log("\n\nEXAMPLE 7: Signal Engine Integration");
    console.log("─".repeat(40));
    example7_signalEngineIntegration();
    
    console.log("\n\nEXAMPLE 8: Real-World Scenario");
    console.log("─".repeat(40));
    example8_realWorldScenario();
    
  } catch (error) {
    console.error("❌ Error:", error.message);
    console.error(error.stack);
  }
}

module.exports = {
  example1_swingDetection,
  example2_bosAndChoCh,
  example3_fvgDetection,
  example4_orderBlockDetection,
  example5_zoneManager,
  example6_fullAnalysis,
  example7_signalEngineIntegration,
  example8_realWorldScenario,
};
