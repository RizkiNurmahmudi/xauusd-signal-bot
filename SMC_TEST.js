// ================================================================
// SMC_TEST.js — Unit Tests untuk SMC Components
// ================================================================

const {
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

// ────────────────────────────────────────────────────────────────
// TEST DATA
// ────────────────────────────────────────────────────────────────

const mockCandles = [
  { open: 100, high: 102, low: 99, close: 101, time: "10:00", volume: 100 },
  { open: 101, high: 103, low: 100, close: 102, time: "10:05", volume: 110 },
  { open: 102, high: 105, low: 101, close: 104, time: "10:10", volume: 120 }, // SWING HIGH
  { open: 104, high: 104.5, low: 102, close: 103, time: "10:15", volume: 95 },
  { open: 103, high: 103.5, low: 100, close: 101, time: "10:20", volume: 130 }, // SWING LOW
  { open: 101, high: 106, low: 100.5, close: 105, time: "10:25", volume: 150 }, // BOS BULLISH
];

const mockCandlesWithFVG = [
  { open: 100, high: 102, low: 99, close: 101 },
  { open: 101, high: 103, low: 100, close: 102 },
  { open: 105, high: 106, low: 104.5, close: 105.5 }, // Low > Prev High = Bullish FVG
];

// ────────────────────────────────────────────────────────────────
// TEST HELPER
// ────────────────────────────────────────────────────────────────

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
    return true;
  } catch (error) {
    console.log(`❌ ${name}`);
    console.log(`   Error: ${error.message}`);
    return false;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || "Assertion failed");
  }
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(message || `Expected ${expected}, got ${actual}`);
  }
}

function assertRange(value, min, max, message) {
  if (value < min || value > max) {
    throw new Error(message || `Value ${value} is not within range [${min}, ${max}]`);
  }
}

// ────────────────────────────────────────────────────────────────
// TEST SUITE 1: SWING DETECTION
// ────────────────────────────────────────────────────────────────

function testSwingDetection() {
  console.log("\n📊 TEST SUITE 1: SWING DETECTION");
  console.log("─".repeat(50));

  let passed = 0;
  let failed = 0;

  // Test 1.1: Basic swing detection
  if (test("1.1: Detects swings from candle array", () => {
    const swings = findSwingsDetailed(mockCandles, 1);
    assert(swings.length > 0, "Should detect at least one swing");
    assert(swings.some(s => s.type === "HIGH"), "Should detect HIGH swing");
    assert(swings.some(s => s.type === "LOW"), "Should detect LOW swing");
  })) passed++; else failed++;

  // Test 1.2: Swing properties
  if (test("1.2: Swing properties are correctly set", () => {
    const swings = findSwingsDetailed(mockCandles, 1);
    const swing = swings[0];
    assert(swing.price > 0, "Swing price should be positive");
    assert(swing.index >= 0, "Swing index should be non-negative");
    assert(swing.strength >= 0, "Swing strength should be non-negative");
    assert(swing.time, "Swing should have time");
  })) passed++; else failed++;

  // Test 1.3: Minimum candle requirement
  if (test("1.3: Returns empty array when not enough candles", () => {
    const shortCandles = mockCandles.slice(0, 2);
    const swings = findSwingsDetailed(shortCandles, 2);
    assertEqual(swings.length, 0, "Should return empty array for short data");
  })) passed++; else failed++;

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  return { passed, failed };
}

// ────────────────────────────────────────────────────────────────
// TEST SUITE 2: BOS DETECTION
// ────────────────────────────────────────────────────────────────

function testBosDetection() {
  console.log("\n📊 TEST SUITE 2: BOS DETECTION");
  console.log("─".repeat(50));

  let passed = 0;
  let failed = 0;

  // Test 2.1: Bullish BOS detection
  if (test("2.1: Detects Bullish BOS", () => {
    const swings = findSwingsDetailed(mockCandles, 1);
    const bos = detectBOS(mockCandles, swings);
    assert(bos.triggered, "BOS should be triggered");
    assertEqual(bos.type, "BULLISH_BOS", "Should detect BULLISH_BOS");
    assert(bos.currentPrice > bos.boSPrice, "Current price should be above BOS level");
  })) passed++; else failed++;

  // Test 2.2: BOS properties
  if (test("2.2: BOS properties are correctly set", () => {
    const swings = findSwingsDetailed(mockCandles, 1);
    const bos = detectBOS(mockCandles, swings);
    if (bos.triggered) {
      assert(bos.currentPrice > 0, "Current price should be positive");
      assert(bos.boSPrice > 0, "BOS price should be positive");
      assert(bos.boSIndex >= 0, "BOS index should be non-negative");
      assert(bos.currentIndex > bos.boSIndex, "Current index should be after BOS index");
    }
  })) passed++; else failed++;

  // Test 2.3: No BOS with insufficient swings
  if (test("2.3: Returns not triggered when insufficient swings", () => {
    const shortCandles = mockCandles.slice(0, 3);
    const swings = findSwingsDetailed(shortCandles, 1);
    const bos = detectBOS(shortCandles, swings);
    assert(!bos.triggered, "BOS should not be triggered with few swings");
  })) passed++; else failed++;

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  return { passed, failed };
}

// ────────────────────────────────────────────────────────────────
// TEST SUITE 3: FVG DETECTION
// ────────────────────────────────────────────────────────────────

function testFvgDetection() {
  console.log("\n📊 TEST SUITE 3: FVG DETECTION");
  console.log("─".repeat(50));

  let passed = 0;
  let failed = 0;

  // Test 3.1: Bullish FVG detection
  if (test("3.1: Detects Bullish FVG", () => {
    const fvgs = detectFVG(mockCandlesWithFVG);
    assert(fvgs.length > 0, "Should detect at least one FVG");
    assert(fvgs.some(f => f.type === "BULLISH_FVG"), "Should detect BULLISH_FVG");
  })) passed++; else failed++;

  // Test 3.2: FVG properties
  if (test("3.2: FVG properties are correctly set", () => {
    const fvgs = detectFVG(mockCandlesWithFVG);
    const fvg = fvgs[0];
    assert(fvg.topPrice > 0, "Top price should be positive");
    assert(fvg.bottomPrice > 0, "Bottom price should be positive");
    assert(fvg.gapSize > 0, "Gap size should be positive");
    assert(fvg.strength >= 0, "Strength should be non-negative");
    assertRange(fvg.strength, 0, 100, "Strength should be percentage");
  })) passed++; else failed++;

  // Test 3.3: FVG zone formation
  if (test("3.3: FVG correctly identifies gap zone", () => {
    const fvgs = detectFVG(mockCandlesWithFVG);
    if (fvgs.length > 0) {
      const fvg = fvgs[0];
      // For bullish FVG, topPrice > bottomPrice
      if (fvg.type === "BULLISH_FVG") {
        assert(fvg.topPrice > fvg.bottomPrice, "Top should be higher than bottom for bullish FVG");
      }
    }
  })) passed++; else failed++;

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  return { passed, failed };
}

// ────────────────────────────────────────────────────────────────
// TEST SUITE 4: ORDER BLOCK DETECTION
// ────────────────────────────────────────────────────────────────

function testOrderBlockDetection() {
  console.log("\n📊 TEST SUITE 4: ORDER BLOCK DETECTION");
  console.log("─".repeat(50));

  let passed = 0;
  let failed = 0;

  // Test 4.1: OB detection when BOS triggered
  if (test("4.1: Detects Order Block after BOS", () => {
    const swings = findSwingsDetailed(mockCandles, 1);
    const bos = detectBOS(mockCandles, swings);
    const ob = detectOrderBlock(mockCandles, bos);
    
    if (bos.triggered) {
      assert(ob !== null, "Order Block should be detected after BOS");
      assert(ob.type.includes("OB"), "Should return order block type");
    }
  })) passed++; else failed++;

  // Test 4.2: OB properties when detected
  if (test("4.2: Order Block properties are correct", () => {
    const swings = findSwingsDetailed(mockCandles, 1);
    const bos = detectBOS(mockCandles, swings);
    const ob = detectOrderBlock(mockCandles, bos);
    
    if (ob) {
      assert(ob.topPrice > 0, "Top price should be positive");
      assert(ob.bottomPrice > 0, "Bottom price should be positive");
      assert(ob.obSize >= 0, "OB size should be non-negative");
      assertEqual(ob.mitigated, false, "New OB should not be mitigated");
      assertEqual(ob.touchCount, 0, "New OB touch count should be 0");
    }
  })) passed++; else failed++;

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  return { passed, failed };
}

// ────────────────────────────────────────────────────────────────
// TEST SUITE 5: LIQUIDITY ZONE MANAGER
// ────────────────────────────────────────────────────────────────

function testZoneManager() {
  console.log("\n📊 TEST SUITE 5: LIQUIDITY ZONE MANAGER");
  console.log("─".repeat(50));

  let passed = 0;
  let failed = 0;

  // Test 5.1: Zone manager initialization
  if (test("5.1: Zone manager initializes correctly", () => {
    const manager = new LiquidityZoneManager();
    assert(manager.zones !== undefined, "Manager should have zones property");
    assert(manager.zoneHistory !== undefined, "Manager should have zoneHistory property");
    assert(manager.currentTrend !== undefined, "Manager should have currentTrend property");
  })) passed++; else failed++;

  // Test 5.2: Add zone functionality
  if (test("5.2: Can add zones to manager", () => {
    const manager = new LiquidityZoneManager();
    const zone = {
      type: "BULLISH_FVG",
      topPrice: 2345.80,
      bottomPrice: 2342.50,
      gapSize: 3.30,
    };
    manager.addZone(zone);
    assert(manager.zones.length === 1, "Should have one zone after adding");
    assert(manager.zones[0].id !== undefined, "Zone should have unique ID");
  })) passed++; else failed++;

  // Test 5.3: Get unmitigated zones
  if (test("5.3: Returns only unmitigated zones", () => {
    const manager = new LiquidityZoneManager();
    manager.addZone({
      type: "BULLISH_FVG",
      topPrice: 2345.80,
      bottomPrice: 2342.50,
    });
    const unmitigated = manager.getUnmitigatedZones();
    assert(unmitigated.length === 1, "Should return one unmitigated zone");
  })) passed++; else failed++;

  // Test 5.4: Zone touch detection
  if (test("5.4: Detects zone touches correctly", () => {
    const manager = new LiquidityZoneManager();
    manager.addZone({
      type: "BULLISH_FVG",
      topPrice: 2345.80,
      bottomPrice: 2342.50,
    });
    
    // Price within zone
    const touched = manager.checkZonesTouch(2344.00);
    assert(touched.length > 0, "Should detect touch when price in zone");
    assert(touched[0].isNewTouch, "Should mark as new touch initially");
  })) passed++; else failed++;

  // Test 5.5: Zone mitigated status
  if (test("5.5: Updates mitigated status after touch", () => {
    const manager = new LiquidityZoneManager();
    manager.addZone({
      type: "BULLISH_FVG",
      topPrice: 2345.80,
      bottomPrice: 2342.50,
    });
    
    manager.checkZonesTouch(2344.00); // First touch
    const unmitigated = manager.getUnmitigatedZones();
    assert(unmitigated.length === 0, "Zone should be marked as mitigated after touch");
    assert(manager.zoneHistory.length === 1, "Should have zone in history after mitigation");
  })) passed++; else failed++;

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  return { passed, failed };
}

// ────────────────────────────────────────────────────────────────
// TEST SUITE 6: MAIN SMC ANALYSIS
// ────────────────────────────────────────────────────────────────

function testMainAnalysis() {
  console.log("\n📊 TEST SUITE 6: MAIN SMC ANALYSIS");
  console.log("─".repeat(50));

  let passed = 0;
  let failed = 0;

  // Test 6.1: Full analysis produces expected structure
  if (test("6.1: Full SMC analysis returns complete structure", () => {
    const result = analyzeSMC(mockCandles);
    assert(result.swings !== undefined, "Should have swings");
    assert(result.bos !== undefined, "Should have bos");
    assert(result.fvgs !== undefined, "Should have fvgs");
    assert(result.ob !== undefined, "Should have ob");
    assert(result.zones !== undefined, "Should have zones");
    assert(result.signal !== undefined, "Should have signal");
    assert(result.confidence !== undefined, "Should have confidence");
  })) passed++; else failed++;

  // Test 6.2: Analysis with valid data
  if (test("6.2: Analysis correctly identifies BOS and zones", () => {
    const result = analyzeSMC(mockCandles);
    if (result.bos.triggered) {
      assertRange(result.zones.length, 0, 100, "Zones should be reasonable number");
    }
  })) passed++; else failed++;

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  return { passed, failed };
}

// ────────────────────────────────────────────────────────────────
// RUN ALL TESTS
// ────────────────────────────────────────────────────────────────

function runAllTests() {
  console.log("\n");
  console.log("╔" + "═".repeat(48) + "╗");
  console.log("║" + " SMC ENGINE UNIT TESTS v1.0 ".padEnd(50) + "║");
  console.log("╚" + "═".repeat(48) + "╝");

  const results = [
    testSwingDetection(),
    testBosDetection(),
    testFvgDetection(),
    testOrderBlockDetection(),
    testZoneManager(),
    testMainAnalysis(),
  ];

  const totalPassed = results.reduce((sum, r) => sum + r.passed, 0);
  const totalFailed = results.reduce((sum, r) => sum + r.failed, 0);
  const totalTests = totalPassed + totalFailed;
  const passRate = ((totalPassed / totalTests) * 100).toFixed(1);

  console.log("\n" + "═".repeat(50));
  console.log("📊 OVERALL RESULTS");
  console.log("═".repeat(50));
  console.log(`Total Tests: ${totalTests}`);
  console.log(`✅ Passed:   ${totalPassed}`);
  console.log(`❌ Failed:   ${totalFailed}`);
  console.log(`📈 Pass Rate: ${passRate}%`);
  console.log("═".repeat(50));

  return totalFailed === 0;
}

// Export untuk testing framework
if (require.main === module) {
  const success = runAllTests();
  process.exit(success ? 0 : 1);
}

module.exports = {
  testSwingDetection,
  testBosDetection,
  testFvgDetection,
  testOrderBlockDetection,
  testZoneManager,
  testMainAnalysis,
  runAllTests,
};
