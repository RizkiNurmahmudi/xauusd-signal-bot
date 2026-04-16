# SMC Architecture & Flow Diagrams

## 1. Overall System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      XAUUSD BOT v3.0 ARCHITECTURE              │
└─────────────────────────────────────────────────────────────────┘

                            DATA FETCHER
                                  │
                    ┌─────────────┼─────────────┐
                    ▼             ▼             ▼
              5M Candles    15M Candles   1H Candles
                    │             │             │
                    └─────────────┼─────────────┘
                                  │
                          ┌───────▼────────┐
                          │  SIGNAL ENGINE │ v3.0
                          └───────┬────────┘
                                  │
                ┌─────────────────┼─────────────────┐
                ▼                 ▼                 ▼
    ┌──────────────────┐  ┌──────────────┐  ┌──────────────┐
    │   INDICATORS     │  │  SMC ENGINE  │  │  RISK MGMT   │
    ├──────────────────┤  ├──────────────┤  ├──────────────┤
    │ • RSI            │  │ • Swings     │  │ • Position   │
    │ • MACD           │  │ • BOS/ChoCh  │  │ • Stop Loss  │
    │ • EMA            │  │ • FVG        │  │ • TP Levels  │
    │ • Bollinger Bands│  │ • Order Block│  │ • Risk Limit │
    │ • VWAP           │  │ • Zones      │  └──────────────┘
    │ • ADX            │  └──────────────┘
    │ • Volume         │
    │ • Patterns       │
    └──────────────────┘
                │
                ├─── 14 Technical Conditions ────┐
                └─── 1 SMC Condition (Zone) ─────┤
                                                 │
                                  ┌──────────────▼───────────┐
                                  │   SIGNAL GENERATION      │
                                  │   (15 conditions total)  │
                                  └──────────────┬───────────┘
                                                 │
                      ┌──────────────────────────┼─────────────────────────┐
                      ▼                          ▼                         ▼
              ┌─────────────────┐      ┌──────────────────┐     ┌─────────────────┐
              │   SESSION FILTER │      │   NEWS FILTER    │      │  RISK PROTECTION│
              │ • London/NY only │      │ • High impact    │      │ • Daily limit   │
              │ • Overlap check  │      │ • 30min blackout │      │ • Loss limit    │
              └────────┬─────────┘      └────────┬─────────┘      └────────┬────────┘
                       │                         │                        │
                       └─────────────────────────┼────────────────────────┘
                                                 │
                                    ┌────────────▼─────────────┐
                                    │   TELEGRAM BOT (OUTPUT)  │
                                    │   • Signal broadcast     │
                                    │   • Command handling     │
                                    │   • Report generation    │
                                    └──────────────────────────┘
```

---

## 2. SMC Component Hierarchy

```
┌──────────────────────────────────────────────────────────┐
│              SMART MONEY CONCEPT (SMC) ENGINE            │
└──────────────────────────────────────────────────────────┘

                        analyzeSMC()
                        (Main entry)
                             │
                ┌────────────┬┼┬────────────┐
                ▼            ││            ▼
    ┌─────────────────┐     ││  ┌──────────────────┐
    │ SWING DETECTION │     ││  │ STRUCTURE ANALYSIS│
    ├─────────────────┤     ││  ├──────────────────┤
    │ Input: Candles  │     ││  │ • detectBOS()    │
    │ Process:        │     ││  │ • detectChoCh()  │
    │ • Fraktal scan  │     ││  │                  │
    │ • Strength calc │     ││  │ Input: Candles   │
    │ Output: Swings  │     ││  │   + Swings       │
    │ [{type,price}]  │     ││  │ Output:          │
    └────────┬────────┘     ││  │ {triggered,type} │
             │              ││  └─────────┬────────┘
             │              ││            │
             └──────────────┼┼────────────┘
                            ││
                ┌───────────┬┼┬───────────┐
                ▼           ││           ▼
    ┌──────────────────┐   ││  ┌──────────────────┐
    │   FVG DETECTION  │   ││  │ ORDER BLOCK FIND │
    ├──────────────────┤   ││  ├──────────────────┤
    │ Input: Candles   │   ││  │ Input: Candles,  │
    │ Process:         │   ││  │   BOS signal     │
    │ • 3-bar pattern  │   ││  │ Process:         │
    │ • Gap identify   │   ││  │ • Lookback scan  │
    │ Output: FVGs     │   ││  │ • Opposite dir   │
    │ [{type,zone}]    │   ││  │ Output: OB       │
    └────────┬─────────┘   ││  │ {type,zone}      │
             │             ││  └────────┬─────────┘
             │             ││           │
             └─────────────┼┼───────────┘
                           ││
                           ▼▼
            ┌──────────────────────────┐
            │  LIQUIDITY ZONE MANAGER  │
            ├──────────────────────────┤
            │ • Combine FVGs + OBs     │
            │ • Track mitigated status │
            │ • Check zone touches     │
            │ • Manage active zones    │
            └────────┬─────────────────┘
                     │
                     ▼
            ┌──────────────────────┐
            │  FINAL SMC RESULT    │
            ├──────────────────────┤
            │ {                    │
            │   swings,            │
            │   bos,               │
            │   fvgs,              │
            │   ob,                │
            │   zones,             │
            │   signal,            │
            │   confidence         │
            │ }                    │
            └──────────────────────┘
```

---

## 3. Signal Flow dengan SMC Integration

```
┌─────────────────────────────────────────────────────────────┐
│                    SIGNAL GENERATION FLOW                   │
└─────────────────────────────────────────────────────────────┘

                 PRIMARY CANDLES (5M)
                          │
              ┌───────────┴───────────┐
              ▼                       ▼
           RSI, MACD,            SMC ANALYSIS
           EMA, Patterns         (NEW Step 9)
                  │                   │
                  │          ┌────────▼─────────┐
                  │          │ Find Swings      │
                  │          │ Detect BOS/ChoCh │
                  │          │ Find FVG/OB      │
                  │          │ Manage Zones     │
                  │          └────────┬─────────┘
                  │                   │
              ┌───┴───────────────────┴───┐
              ▼                           ▼
    ┌─────────────────────┐   ┌──────────────────┐
    │ 14 TECHNICAL        │   │ SMC ZONE COND    │
    │ CONDITIONS:         │   ├──────────────────┤
    │ 1. RSI < 35         │   │ Price in zone OR │
    │ 2. StochRSI < 30    │   │ Distance < ATR   │
    │ 3-7. ... (more)     │   │                  │
    │ 8-14. ... (rest)    │   │ [Condition #15]  │
    └─────────┬───────────┘   └────────┬─────────┘
              │                        │
              └────────────┬───────────┘
                           │
                ┌──────────▼──────────┐
                │ MIN CONDITIONS MET? │ ← 8+ dari 15
                │ & MIN CONFIDENCE?   │
                └──────────┬──────────┘
                           │
                    ┌──────┴──────┐
                    ▼             ▼
               YES        ┌──NO──┐
                │         │      │
         ┌─────▼─────┐  ┌─▼─────────┐
         │   SIGNAL  │  │ NO_TRADE  │
         │ GENERATED │  │ (Reason)  │
         └─────┬─────┘  └───────────┘
               │
       ┌───────▼────────┐
       │ OUTPUT SIGNAL  │
       ├────────────────┤
       │ entry price    │
       │ stop loss      │
       │ TP levels      │
       │ conditions met │
       │ INDICATORS     │
       │ + SMC DATA:    │
       │   ├─ swings    │
       │   ├─ BOS       │
       │   ├─ zones     │
       │   └─ in-zone   │
       └────────────────┘
```

---

## 4. Zone Lifecycle Diagram

```
┌──────────────────────────────────────────────────┐
│          ZONE LIFECYCLE IN MANAGER               │
└──────────────────────────────────────────────────┘

BIRTH: Zone Creation
┌──────────────┐
│ FVG Detected │  OR  │ OB Detected │
│ OR           │      │             │
│ New Zone ID  │      │             │
└──────┬───────┘      └─────┬───────┘
       │                    │
       └────────┬───────────┘
                │
    ┌───────────▼───────────┐
    │  ADD TO ZONES ARRAY   │
    │  active = TRUE        │
    │  mitigated = FALSE    │
    │  touchCount = 0       │
    └───────────┬───────────┘
                │
    ┌───────────▼──────────────┐
    │ TRACK IN ACTIVE LIST     │
    │ getUnmitigatedZones()    │
    └───────────┬──────────────┘
                │
     ┌──────────▼──────────┐
     │ PRICE APPROACHING?  │
     │ < 1 ATR distance    │
     └──┬──────────────┬───┘
        │              │
       YES            NO
        │              │
        │              └──► WAIT (in active list)
        │
  ┌─────▼──────────┐
  │ PRICE TAPS?    │
  │ within zone    │
  └──┬──────┬──────┘
     │      │
    YES    NO
     │      │
     │      └──► WAIT (in active list)
     │
  ┌──▼────────────────┐
  │ ZONE MITIGATED    │
  │ • touchCount++    │
  │ • mitigated=TRUE  │
  └──┬─────────────────┤
     │                 │
     ├─ REMOVE from    │
     │   active list   │
     │                 │
     ├─ MOVE to        │
     │   zoneHistory   │
     │                 │
     └─ AVOID RE-ENTRY │
        (liquid used)
```

---

## 5. Real Trade Example Flow

```
CANDLESTICK CHART (1 hour of 5M charts):

Price      │
2350 ──────┤         ╱╲
2345       │       ╱    ╲  ◄── Swing High (SH)
2340 ──────┤     ╱────────╲
2335       │   ╱            ╲
2330 ──────┤ ╱                ╲      ╱╲  ◄─ Price back at zone
2325       │                   ╲  ╱    │
2320 ──────┤                     ╱     │
           └──────────────────────────

TIMELINE:

T₁: Swing High @ 2347.5 detected
    └─ 2 candles left & right have lower highs

T₂: Price falls to 2332.0 → Swing Low formed
    └─ 2 candles left & right have higher lows

T₃: BOS Bullish triggered!
    └─ Close > 2347.5 (Swing High)
    └─ Identifies Order Block (pre-BOS bearish candle)
    └─ Identifies FVG (gap between candles)

T₄: Zones created
    ├─ Order Block: 2343.5 - 2341.2
    ├─ Bullish FVG: 2345.8 - 2342.5
    └─ Both "unmitigated" (not touched yet)

T₅: Price pulls back
    └─ Approaching OB zone @ 2343.0

T₆: Candlestick Pattern confirmation
    └─ Pin bar bullish at 2342.5

T₇: ENTRY SIGNAL GENERATED
    ├─ Condition #15 met (in OB zone)
    ├─ All other 14 conditions met
    └─ Signal = "LONG" with confidence "High"

T₈: Price taps OB zone
    └─ Zone marked as mitigated
    └─ Zone moved to history

T₉: Price continues up
    └─ Target achieved
    └─ Trade closed
```

---

## 6. Condition Evaluation Matrix

```
┌────────────────────────────────────────────────────────┐
│           15-CONDITION EVALUATION MATRIX               │
└────────────────────────────────────────────────────────┘

                    LONG SETUP
┌──┬──────────────────────┬─────────┬──────────────────┐
│# │ Condition            │ Weight  │ Example (MET)    │
├──┼──────────────────────┼─────────┼──────────────────┤
│1 │ RSI ≤ 35 (oversold)  │ High    │ RSI = 32         │
│2 │ StochRSI ≤ 30       │ High    │ K = 25           │
│3 │ StochRSI K>D        │ High    │ 25 > 20          │
│4 │ Price > EMA9 & 21   │ Wajib   │ 2345 > EMA       │
│5 │ Price > VWAP        │ High    │ 2345 > 2343      │
│6 │ RSI rising          │ High    │ 32 > 30          │
│7 │ MACD positive       │ Medium  │ hist=+0.5        │
│8 │ %B ≤ 0.3            │ Medium  │ %B=0.2           │
│9 │ Volume spike        │ Medium  │ ratio=1.5x       │
│10│ Pattern bullish     │ Medium  │ Pin Bar          │
│11│ MTF not bearish     │ Medium  │ Neutral          │
│12│ HTF not bearish     │ High    │ Bullish          │
│13│ ADX ≥ 25            │ High    │ ADX=28           │
│14│ Not near resist     │ Medium  │ distance=3pts    │
│15│ SMC zone aligned    │ High    │ In OB zone ✅    │
├──┴──────────────────────┴─────────┴──────────────────┤
│ Require: 8+ dari 15 conditions terpenuhi            │
│          MIN CONFIDENCE level (High/Medium/Low)     │
└──────────────────────────────────────────────────────┘

Met:    ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ❌ ❌ ✅ ✅ ✅ ✅
Count:  15/15 (100%) → SIGNAL = HIGH CONFIDENCE ✅
```

---

## 7. Component Dependencies

```
┌─────────────────────────────────────────────────────┐
│            COMPONENT DEPENDENCIES                   │
└─────────────────────────────────────────────────────┘

    INDICATORS.JS
    ├─ findSwingsDetailed()
    │  └─ Used by: smcEngine.js
    │             (for analyzeSMC)
    │
    ├─ detectBOS()
    │  └─ Requires: findSwingsDetailed() output
    │  └─ Used by: smcEngine.js
    │
    └─ detectChoCh()
       └─ Requires: findSwingsDetailed() output
       └─ Used by: smcEngine.js


    SMCENGINE.JS
    ├─ detectFVG()
    │  └─ Input: candles array
    │  └─ Used by: analyzeSMC()
    │
    ├─ detectOrderBlock()
    │  └─ Requires: detectBOS() output
    │  └─ Used by: analyzeSMC()
    │
    ├─ LiquidityZoneManager
    │  └─ Used by: Manual zone management
    │  └─ Not auto-used in analyzeSMC (yet)
    │
    └─ analyzeSMC()
       ├─ Calls: findSwingsDetailed()
       ├─ Calls: detectBOS()
       ├─ Calls: detectFVG()
       ├─ Calls: detectOrderBlock()
       └─ Returns: Complete SMC result


    SIGNALENGINE.JS
    ├─ Imports: analyzeSMC()
    ├─ Calls: analyzeSMC(primaryCandles)
    ├─ Evaluates: 15 conditions
    │  └─ #15: SMC Zone Alignment (from SMC result)
    └─ Outputs: Signal with SMC data


    MAIN (INDEX.JS)
    └─ Uses: signalEngine.js
       └─ Gets: Signals with SMC intel
       └─ Action: Trade/broadcast signal
```

---

## 8. Data Flow Example

```
INPUT: 200 Candles (XAUUSD 5M)
│
├─ Step 1: findSwingsDetailed()
│  │
│  ├─ Process: Scan untuk swing high/low (fraktal)
│  │
│  └─ Output: [
│       {type:"HIGH", price:2350.5, index:120, strength:2.3},
│       {type:"LOW", price:2340.2, index:145, strength:1.8},
│       ...
│     ]
│
├─ Step 2: detectBOS()
│  │
│  ├─ Input: candles + swings
│  │
│  ├─ Process: Check close > high swing (bullish) or < low swing (bearish)
│  │
│  └─ Output: {
│       triggered: true,
│       type: "BULLISH_BOS",
│       currentPrice: 2351.0,
│       boSPrice: 2350.5,
│       boSIndex: 155
│     }
│
├─ Step 3: detectFVG()
│  │
│  ├─ Input: candles
│  │
│  ├─ Process: Scan 3-candle patterns untuk gaps
│  │
│  └─ Output: [
│       {type:"BULLISH_FVG", topPrice:2345.8, bottomPrice:2342.5, gapSize:3.3},
│       {type:"BEARISH_FVG", ...}
│     ]
│
├─ Step 4: detectOrderBlock()
│  │
│  ├─ Input: candles + BOS signal
│  │
│  ├─ Process: Find pre-BOS candle dengan opposite direction
│  │
│  └─ Output: {
│       type: "BULLISH_OB",
│       topPrice: 2343.5,
│       bottomPrice: 2341.2,
│       mitigated: false
│     }
│
└─ Output: Complete SMC Analysis
   │
   ├─ swings: [5+ detected swings]
   ├─ bos: {triggered, type, levels}
   ├─ fvgs: [2+ FVG zones]
   ├─ ob: {Order Block zone}
   ├─ zones: [Combined FVG + OB]
   ├─ signal: "BUY_AT_ZONE" or "NONE"
   └─ confidence: 50-100%

NEXT: Signal Engine evaluates 15 conditions
      including SMC #15
      
FINAL: Signal output dengan SMC intel
       Ready untuk broadcast
```

---

**Generated**: 2026-04-16  
**Version**: v3.0  
**Status**: Complete ✅
