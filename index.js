// ================================================================
// index.js — XAUUSD Signal Bot v2.0 — Main Entry Point
// Full-featured: MTF, Session, News, Risk, Logger, Backtester
// ================================================================

require("dotenv").config();

const config           = require("./config");
const { fetchMultiTimeframe, fetchCandles } = require("./dataFetcher");
const { analyzeSignal }                    = require("./signalEngine");
const { isValidTradingSession }            = require("./sessionFilter");
const { isNewsBlackout, getTodayEvents }   = require("./newsFilter");
const { isTradingAllowed, getRiskSnapshot } = require("./riskManager");
const { logSignal, formatDailyReport }     = require("./logger");
const { runBacktest, formatBacktestReport } = require("./backtester");
const {
  broadcastSignal,
  broadcastDailyReport,
  processUpdates,
  sendMessage,
  sendStatus,
  subscribedChats,
} = require("./telegramBot");

// ── Anti-duplikat ─────────────────────────────────────────────
let lastSignalType = null;
let lastSignalTime = 0;
let dailyReportSent = false;

// ──────────────────────────────────────────────────────────────
//  SCAN UTAMA
// ──────────────────────────────────────────────────────────────

async function runScan(targetChatId = null) {
  const silent = targetChatId !== null;
  const prefix = silent ? `[ManualScan @${targetChatId}]` : "[AutoScan]";

  console.log(`\n${prefix} ${new Date().toISOString()} — Mulai scan...`);

  // ── 1. Cek sesi trading ─────────────────────────────────
  const session = isValidTradingSession();
  if (!session.allowed) {
    console.log(`${prefix} Sesi tidak valid: ${session.reason}`);
    if (silent) {
      await sendMessage(targetChatId, `🌙 *Session Filter*\n\n_${session.reason}_`);
    }
    return null;
  }

  // ── 2. Cek news blackout ────────────────────────────────
  const news = await isNewsBlackout();
  if (news.blocked) {
    console.log(`${prefix} News blackout: ${news.reason}`);
    if (silent) {
      await sendMessage(targetChatId, `📰 *News Blackout*\n\n_${news.reason}_`);
    } else {
      await broadcastSignal(null, config.TIMEFRAME, session.session, {
        type: "news", reason: news.reason,
      });
    }
    return null;
  }

  // ── 3. Cek risk management ──────────────────────────────
  const risk = isTradingAllowed();
  if (!risk.allowed) {
    console.log(`${prefix} Trading dihentikan: ${risk.reason}`);
    if (silent) {
      await sendMessage(targetChatId, `🛡️ *Risk Protection*\n\n_${risk.reason}_`);
    }
    return null;
  }

  // ── 4. Fetch data multi-timeframe ───────────────────────
  let primary, mid, high;
  try {
    const data = await fetchMultiTimeframe();
    primary = data.primary;
    mid     = data.mid;
    high    = data.high;
    console.log(`${prefix} Data: Primary ${primary.length}c | MTF ${mid.length}c | HTF ${high.length}c`);
  } catch (err) {
    console.error(`${prefix} Gagal fetch data:`, err.message);
    if (silent) {
      await sendMessage(targetChatId, `⚠️ *Error*\nGagal ambil data market:\n_${err.message}_`);
    }
    return null;
  }

  // ── 5. Analisis sinyal ──────────────────────────────────
  const result = analyzeSignal(primary, mid, high);
  result.session = session.session;

  console.log(
    `${prefix} Signal: ${result.signal}` +
    (result.confidence ? ` | Confidence: ${result.confidence} | Conds: ${result.conditionsMet}/${result.conditionsTotal}` : "") +
    (result.rsi ? ` | RSI: ${result.rsi} | ADX: ${result.adx}` : "")
  );

  // ── 6. Anti-duplikat sinyal ─────────────────────────────
  const now = Date.now();
  if (!silent && result.signal !== "NO_TRADE") {
    if (result.signal === lastSignalType && now - lastSignalTime < config.SIGNAL_COOLDOWN_MS) {
      console.log(`${prefix} Cooldown aktif. Sinyal ${result.signal} tidak dikirim ulang.`);
      return result;
    }
    lastSignalType = result.signal;
    lastSignalTime = now;
  }

  // ── 7. Log & broadcast ──────────────────────────────────
  if (result.signal !== "NO_TRADE") {
    logSignal(result);
  }

  if (silent) {
    await sendStatus(targetChatId, result, config.TIMEFRAME, session.session);
  } else {
    await broadcastSignal(result, config.TIMEFRAME, session.session);
  }

  return result;
}

// ──────────────────────────────────────────────────────────────
//  BACKTEST ON DEMAND
// ──────────────────────────────────────────────────────────────

async function runBacktestOnDemand(chatId) {
  await sendMessage(chatId, `⏳ _Menjalankan backtest pada ${config.BACKTEST_CANDLES} candle historis..._`);

  try {
    const primary = await fetchCandles(config.SYMBOL, config.BACKTEST_TIMEFRAME, config.BACKTEST_CANDLES);
    const mid     = await fetchCandles(config.SYMBOL, config.MTF_TIMEFRAME,      100);
    const high    = await fetchCandles(config.SYMBOL, config.HTF_TIMEFRAME,      100);

    const summary = runBacktest(primary, mid, high, 60);
    const report  = formatBacktestReport(summary);

    await sendMessage(chatId, report);
  } catch (err) {
    await sendMessage(chatId, `❌ *Backtest gagal:*\n_${err.message}_`);
    console.error("[Backtest] Error:", err.message);
  }
}

// ──────────────────────────────────────────────────────────────
//  TELEGRAM POLLING
// ──────────────────────────────────────────────────────────────

async function startPolling() {
  console.log("[Bot] Telegram polling aktif...");

  const commandHandler = async ({ command, chatId }) => {
    if (command === "scan") {
      await sendMessage(chatId, "🔍 _Memulai scan manual..._");
      await runScan(chatId);
    } else if (command === "status") {
      await runScan(chatId);
    } else if (command === "backtest") {
      await runBacktestOnDemand(chatId);
    }
  };

  setInterval(async () => {
    try {
      await processUpdates(commandHandler);
    } catch (err) {
      console.error("[Polling]", err.message);
    }
  }, 2000);
}

// ──────────────────────────────────────────────────────────────
//  AUTO-SCAN & DAILY REPORT SCHEDULER
// ──────────────────────────────────────────────────────────────

function startAutoScan() {
  console.log(`[Bot] Auto-scan setiap ${config.SCAN_INTERVAL_MS / 1000}s`);
  setInterval(() => {
    runScan().catch(err => console.error("[AutoScan]", err.message));
  }, config.SCAN_INTERVAL_MS);
}

function startDailyReportScheduler() {
  // Cek tiap menit apakah sudah waktunya kirim report
  setInterval(async () => {
    const now     = new Date();
    const hourUTC = now.getUTCHours();
    const minUTC  = now.getUTCMinutes();
    const isToday = now.toISOString().split("T")[0];

    if (hourUTC === config.DAILY_REPORT_HOUR_UTC && minUTC === 0 && !dailyReportSent) {
      console.log("[Bot] Mengirim daily performance report...");
      await broadcastDailyReport();
      dailyReportSent = true;
      // Reset flag keesokan harinya
      setTimeout(() => { dailyReportSent = false; }, 2 * 60 * 1000);
    }
  }, 60 * 1000);
}

// ──────────────────────────────────────────────────────────────
//  STARTUP
// ──────────────────────────────────────────────────────────────

async function main() {
  console.log("═══════════════════════════════════════════════════");
  console.log("  🥇 XAUUSD Signal Bot v2.0 — High-Winrate Engine  ");
  console.log("═══════════════════════════════════════════════════");
  console.log(`  Symbol:        ${config.SYMBOL}`);
  console.log(`  Primary TF:    ${config.TIMEFRAME}`);
  console.log(`  MTF:           ${config.MTF_TIMEFRAME}`);
  console.log(`  HTF:           ${config.HTF_TIMEFRAME}`);
  console.log(`  RSI Period:    ${config.RSI_PERIOD}`);
  console.log(`  EMA:           ${config.EMA_FAST}/${config.EMA_SLOW}/${config.EMA_TREND}`);
  console.log(`  ADX Min:       ${config.ADX_TRENDING}`);
  console.log(`  Min Signals:   ${config.MIN_SIGNAL_CONFIDENCE} Confidence`);
  console.log(`  Risk/Trade:    ${config.RISK_PERCENT}%`);
  console.log(`  Daily Loss Lim: ${config.MAX_DAILY_LOSS_PERCENT}%`);
  console.log(`  Session Filter: ${config.SESSION_FILTER_ENABLED}`);
  console.log(`  News Filter:    ${config.NEWS_FILTER_ENABLED}`);
  console.log("═══════════════════════════════════════════════════\n");

  // Kirim notifikasi startup ke semua subscriber
  for (const chatId of subscribedChats) {
    await sendMessage(chatId,
      `🚀 *XAUUSD Signal Bot v2.0 Started*\n\n` +
      `📊 14-Condition Multi-Confirmation System\n` +
      `🌐 Multi-Timeframe: ${config.TIMEFRAME} + ${config.MTF_TIMEFRAME} + ${config.HTF_TIMEFRAME}\n` +
      `🛡️ Risk: ${config.RISK_PERCENT}% per trade | Max Loss: ${config.MAX_DAILY_LOSS_PERCENT}%/day\n` +
      `⏰ Scan interval: ${config.SCAN_INTERVAL_MS / 60000} menit\n\n` +
      `_Bot siap mendeteksi sinyal high-probability..._`
    );
  }

  // Scan pertama
  await runScan();

  // Mulai semua service
  await startPolling();
  startAutoScan();
  startDailyReportScheduler();
}

process.on("uncaughtException", err => {
  console.error("[FATAL] UncaughtException:", err.message, err.stack);
});
process.on("unhandledRejection", reason => {
  console.error("[FATAL] UnhandledRejection:", reason);
});

main();

// ──────────────────────────────────────────────────────────────
//  HUGGING FACE HEALTH CHECK SERVER (WAJIB)
// ──────────────────────────────────────────────────────────────
const express = require('express');
const app = express();
const PORT = process.env.PORT || 7860;

app.get('/', (req, res) => {
  res.send('✅ XAUUSD Signal Bot v2.0 is Running OK!');
});

// Tambahkan '0.0.0.0' di sini agar Hugging Face bisa mengakses port-nya
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Server] Health check berjalan di port ${PORT}`);
});