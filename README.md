---
title: XAUUSD Bot V2
emoji: 📈
colorFrom: blue
colorTo: indigo
sdk: docker
pinned: false
---

# 🥇 XAUUSD Signal Bot v3.0 — SMC + High-Winrate Engine

Bot trading signal otomatis untuk **XAU/USD (Gold)** dengan sistem **Smart Money Concept (SMC)** + multi-konfirmasi 15 kondisi, dirancang untuk scalping dengan target winrate **65–80%**.

**NEW in v3.0**: Integrasi penuh Smart Money Concept (Swing Detection, BOS, FVG, Order Blocks, Zone Management)

**NEW in v3.1**: `/quickscan` command untuk analisa cepat SMC + RSI tanpa memproses 14 kondisi penuh

---

## 🗂️ Struktur File

```
xauusd-bot-v3/
├── index.js           # Entry point — orkestrasi semua modul
├── config.js          # Semua parameter & konfigurasi
├── indicators.js      # Kalkulasi: RSI, StochRSI, EMA, MACD, BB, VWAP, ADX, ATR, Patterns
│                      # + SMC: findSwingsDetailed, detectBOS, detectChoCh
├── smcEngine.js       # 🆕 Smart Money Concept Engine
│                      # - FVG Detection (3-candle gaps)
│                      # - Order Block Detection (pre-BOS candles)
│                      # - Liquidity Zone Manager (tracking & mitigation)
│                      # - Full SMC Analysis
├── signalEngine.js    # 🆕 Engine v3.0 dengan SMC integration
│                      # - 15 kondisi (14 teknikal + 1 SMC zone)
│                      # - Output include SMC data (swings, zones, BOS status)
├── dataFetcher.js     # Fetch OHLCV multi-timeframe (Twelve Data API)
├── sessionFilter.js   # Filter sesi London/NY
├── newsFilter.js      # Filter news high-impact
├── riskManager.js     # Position sizing dinamis, trailing SL, daily loss limit
├── logger.js          # Log sinyal, tracking performa, format laporan
├── backtester.js      # Backtesting engine historis
├── telegramBot.js     # Telegram integration
├── SMC_IMPLEMENTATION.md  # 🆕 Dokumentasi lengkap SMC (60+ halaman)
├── SMC_EXAMPLES.js       # 🆕 8 contoh praktis penggunaan SMC
├── logs/              # Folder log otomatis
├── package.json
├── .env.example
└── README.md
```

---

## ⚙️ Setup & Instalasi

### 1. Install dependencies
```bash
npm install
```

### 2. Siapkan API Keys

**Twelve Data API** (data harga):
- Daftar gratis di [twelvedata.com](https://twelvedata.com)
- Plan Free: 800 request/hari
- Rekomendasi: Plan Basic ($8/mo) = 8.000 req/hari untuk scan tiap 5 menit

**Telegram Bot**:
1. Chat [@BotFather](https://t.me/BotFather) → `/newbot`
2. Copy token yang diberikan
3. Dapatkan Chat ID via [@userinfobot](https://t.me/userinfobot)

### 3. Buat file `.env`
```bash
cp .env.example .env
# Edit .env dan isi ketiga variabel
```

### 4. Jalankan
```bash
npm start
```

---

## 🤖 Telegram Commands

| Command        | Fungsi |
|----------------|--------|
| `/start`       | Subscribe & tampilkan panduan |
| `/scan`        | Scan sinyal manual 14-kondisi penuh |
| `/quickscan`   | ⚡ Scan cepat: SMC + RSI analysis |
| `/status`      | Lihat status indikator terkini |
| `/stats`       | Statistik performa hari ini |
| `/backtest`    | Jalankan backtest historis |
| `/sessions`    | Jadwal sesi trading (UTC & WIB) |
| `/help`        | Panduan lengkap |
| `/stop`        | Berhenti berlangganan |

---

## 📐 Sistem Sinyal — 15 Kondisi (v3.0)

### LONG Setup (min 8/15 harus terpenuhi)
| # | Kondisi | Bobot |
|---|---------|-------|
| 1 | RSI ≤ 35 (oversold/exiting) | Tinggi |
| 2 | Stochastic RSI ≤ 30 | Tinggi |
| 3 | StochRSI K cross D ke atas | Tinggi |
| 4 | Harga close > EMA9 & EMA21 | Wajib |
| 5 | Harga close > VWAP | Tinggi |
| 6 | RSI bergerak naik (momentum) | Tinggi |
| 7 | MACD histogram naik & positif | Medium |
| 8 | %B Bollinger Bands ≤ 0.3 (dekat lower) | Medium |
| 9 | Volume ≥ 1.2x rata-rata | Medium |
| 10 | Candlestick pattern bullish | Medium |
| 11 | MTF (15M) tidak bearish | Medium |
| 12 | HTF (1H) tidak bearish | Tinggi |
| 13 | ADX ≥ 25 (trending) | Tinggi |
| 14 | Tidak dekat resistance round number | Medium |
| **15** | **🆕 SMC Zone Alignment (OB/FVG)** | **Tinggi** |

**Kondisi ke-15 (SMC Zone)**:
- Price sedang dalam unmitigated zone (FVG atau Order Block)
- ATAU price distance ke nearest zone < 1 ATR
- Meningkatkan confidence entry dengan mengidentifikasi "smart money areas"

### SHORT Setup (kebalikan LONG)
Semua kondisi dibalik untuk setup bearish. Ke-15 kondisi yang sama diterapkan.

### Signal Output Baru (v3.0)
Setiap sinyal LONG/SHORT sekarang include SMC data:
```json
{
  signal: "LONG",
  entryPrice: 2345.50,
  confidence: "High",
  smc: {
    swings: [{type: "HIGH", price: 2350.5, strength: 2.3}],
    bosTriggered: true,
    fvgCount: 2,
    obExists: true,
    zones: [
      {type: "BULLISH_OB", top: 2343.5, bottom: 2341.2, size: 2.3},
      {type: "BULLISH_FVG", top: 2345.8, bottom: 2342.5, size: 3.3}
    ],
    inZone: true,
    nearestZoneDistance: 0.15
  }
}
```

---

## 🔍 Filter Multi-Layer

### 1. Session Filter
Hanya trading saat:
- 🟢 **London Session** (07:00–12:00 UTC | 14:00–19:00 WIB)
- 🔥 **London-NY Overlap** (12:00–15:00 UTC | 19:00–22:00 WIB) ← Terbaik
- 🟢 **New York Session** (15:00–20:00 UTC | 22:00–03:00 WIB)
- ❌ **Asia Session** (00:00–07:00 UTC) — diblokir

### 2. News Filter
- Otomatis blokir ±30 menit dari event high-impact: NFP, FOMC, CPI, GDP, dll
- Data dari Forex Factory JSON API (update otomatis)

### 3. Risk Protection
- Stop trading jika daily loss ≥ 3%
- Stop trading jika 3 loss berturut-turut
- Reset otomatis keesokan harinya

### 4. Market Condition
- ADX < 20 (ranging) + tidak ada crossover = skip
- Bollinger Bands squeeze = tunggu breakout
- ATR terlalu kecil = volatilitas rendah, skip

### 5. SMC Analysis (NEW in v3.0)
- Otomatis deteksi Swing High/Low dari last 200 candles
- Identify BOS (Break of Structure) untuk konfirmasi trend
- Scan Fair Value Gaps (3-candle gap pattern)
- Locate Order Blocks (pre-BOS structural candles)
- Track zone mitigated status untuk avoid false entries
- **Requirement**: Price harus dalam atau dekat unmitigated zone

---

## 🧠 Smart Money Concept (SMC) Module

### Komponen SMC
1. **Swing Detection** (Fraktal 5-bar)
   - Automated detection Swing High & Swing Low
   - Strength measurement untuk filter noise

2. **BOS & ChoCh**
   - Break of Structure: tren continuation
   - Change of Character: tren reversal
   - Close-based detection (tidak pakai wick)

3. **Liquidity Zones**
   - **Fair Value Gaps (FVG)**: Gap antara candles = untapped liquidity
   - **Order Blocks (OB)**: Pre-BOS candles = smart money entry
   - **Zone Manager**: Tracking mitigated/unmitigated status

4. **Entry Strategy**
   - Wait untuk price tap ke unmitigated zone
   - Add confirmation dari 5M candlestick pattern
   - Combine dengan technical indicators (RSI, MACD, Volume)

### Output SMC dalam Sinyal
```json
"smc": {
  "swings": [
    {"type": "HIGH", "price": 2350.50, "strength": 2.3},
    {"type": "LOW", "price": 2340.20, "strength": 1.8}
  ],
  "bosTriggered": true,
  "fvgCount": 2,
  "obExists": true,
  "zones": [
    {
      "type": "BULLISH_OB",
      "top": 2343.50,
      "bottom": 2341.20,
      "size": 2.30
    },
    {
      "type": "BULLISH_FVG",
      "top": 2345.80,
      "bottom": 2342.50,
      "size": 3.30
    }
  ],
  "inZone": true,
  "nearestZoneDistance": 0.15
}
```

---

---

## ⚡ Quick Scan Feature — Fast SMC + RSI Analysis

### Apa itu Quick Scan?
`/quickscan` command memberikan analisa **cepat** fokus pada **Smart Money Concept + RSI** tanpa perlu menghitung semua 14 kondisi teknikal. Perfect untuk:
- ✅ Mengecek confluence cepat sebelum entry
- ✅ Memvalidasi setup saat news atau volatilitas tinggi
- ✅ Analisa zona FVG & Order Block real-time
- ✅ RSI divergence checking

### Output Quick Scan
```
⚡⚡ XAUUSD QUICK SCAN 🟢 BUY ZONE ⚡⚡
🕐 TF: 5m
📅 2026-04-16T13:30:45

━━━━━━━━━━━━━━━━━━━━━━━━
📍 SMC Analysis
Signal: BUY_AT_ZONE
Confidence: 75%
Zones: 2 zone(s)

📊 Fair Value Gaps
  1. BULLISH_FVG — Gap: 3.50 pts
  2. BULLISH_FVG — Gap: 2.80 pts

🔐 Order Block
Type: BULLISH_OB
Price Range: 2641.20 - 2643.50

━━━━━━━━━━━━━━━━━━━━━━━━
📈 RSI Analysis (Period 14)
RSI Value: 32.5
✅ RSI Bullish Confluence
Stochastic RSI K: 18.2
Stochastic RSI D: 15.6

━━━━━━━━━━━━━━━━━━━━━━━━
📐 Price Levels
Current Price: 2650.50
Swing Low: 2640.20
Swing High: 2660.80

━━━━━━━━━━━━━━━━━━━━━━━━
💡 Summary
SMC: BUY_AT_ZONE
RSI: Bullish Bias
Overall: 🟢 BULLISH CONFLUENCE

_Use this scan for quick confluence checks before entering trades._
```

### Quick Scan vs Full Scan
| Aspek | `/scan` | `/quickscan` |
|-------|---------|--------------|
| Kondisi | 14 teknikal + SMC | Fokus: SMC + RSI |
| Processing | ~2 detik | <1 detik |
| Output | Lengkap + Entry/SL/TP | Ringkas, untuk confluence |
| Use Case | Auto-signal setiap interval | Manual confluence check |
| Accuracy | Lebih tinggi signal | Cepat validasi setup |

---

## 💰 Risk Management

| Parameter | Nilai |
|-----------|-------|
| Risk per trade | 1.5% (konfigurasi: 1–2%) |
| SL Method | ATR-based × 1.5 + Swing Low/High |
| TP1 | Risk:Reward 1:1 |
| TP2 | Risk:Reward 1:2 |
| TP3 | Risk:Reward 1:3 |
| Trailing Stop | Aktif setelah TP1 (berbasis EMA9) |
| Daily Loss Limit | 3% |
| Max Consecutive Loss | 3 trade |

---

## 📊 Output Sinyal Telegram

```
🟢🟢 XAUUSD LONG SIGNAL 🟢🟢
🕐 TF: 5m  |  📍 Sesi: London-NY Overlap
📅 2026-04-16T13:30:00

━━━━━━━━━━━━━━━━━━━━━━━━
💰 Entry:     2650.50
🛑 Stop Loss: 2644.20  (Risk: 6.30 pts)

🎯 TP1: 2656.80  (RR 1:1)
🎯 TP2: 2663.10  (RR 1:2)
🎯 TP3: 2669.40  (RR 1:3)

━━━━━━━━━━━━━━━━━━━━━━━━
📊 Indicators
RSI (14):       28.5
StochRSI K/D:   18.2 / 15.6
EMA 9/21/50:    2649.10 / 2647.30 / 2641.50
VWAP:           2648.20
MACD Hist:      0.0045
BB Upper/Lower: 2662.00 / 2636.00
ADX:            31.2 (+DI: 24.1 / -DI: 18.7)
Volume:         1.8x avg 🔔 SPIKE!
ATR:            4.20

━━━━━━━━━━━━━━━━━━━━━━━━
🌐 Multi-Timeframe
HTF (1H):  BULLISH 📈
MTF (15M): BULLISH 📈
Pattern:   BullishEngulfing 📈

━━━━━━━━━━━━━━━━━━━━━━━━
🔥 Confidence: High
Kondisi: ████████████░░ 12/14

📝 Alasan:
  • RSI 28.5 ≤ 35
  • StochRSI K: 18.2 (oversold)
  • Close 2650.50 > EMA9 & EMA21
  • Close > VWAP 2648.20
  • RSI naik dari 24.1 → 28.5
  • Volume ratio: 1.8x avg
```

---

## 🎯 Target Winrate

| Kondisi | Estimasi Winrate |
|---------|-----------------|
| Semua filter aktif, min 8/14 kondisi | **65–75%** |
| High Confidence saja (semua 14/14) | **72–80%** |
| Tanpa session/news filter | 50–60% |

> 💡 **Tips:** Fokus pada sinyal **High Confidence** selama **London-NY Overlap** untuk hasil optimal.

---

## ⚙️ Konfigurasi Lanjutan

Edit `config.js`:
- `TIMEFRAME` → `"5m"` atau `"15m"`
- `MIN_SIGNAL_CONFIDENCE` → `"Low"` | `"Medium"` | `"High"`
- `SESSION_FILTER_ENABLED` → `true/false`
- `NEWS_FILTER_ENABLED` → `true/false`
- `RISK_PERCENT` → 1–2%
- `MAX_DAILY_LOSS_PERCENT` → threshold stop trading
- `SCAN_INTERVAL_MS` → interval scan otomatis

---

## ⚠️ Disclaimer

Bot ini hanya untuk **edukasi dan penelitian**. Selalu lakukan analisis mandiri, kelola risiko dengan ketat, dan pahami bahwa trading selalu mengandung risiko kerugian. Past performance tidak menjamin hasil di masa depan.
