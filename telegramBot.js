// ================================================================
// telegramBot.js — Telegram Bot lengkap v2.0
// Mengirim sinyal, command handler, daily report, backtest report
// ================================================================

const config = require("./config");
const { getStats, formatDailyReport } = require("./logger");
const { getSessionSchedule }           = require("./sessionFilter");

const TG_API = `https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}`;

// ── Subscriber management ──────────────────────────────────────
const subscribedChats = new Set(
  config.TELEGRAM_CHAT_ID ? [String(config.TELEGRAM_CHAT_ID)] : []
);
let lastUpdateOffset = 0;

// ──────────────────────────────────────────────────────────────
//  FORMATTER PESAN
// ──────────────────────────────────────────────────────────────

function confidenceEmoji(c) {
  return c === "High" ? "🔥" : c === "Medium" ? "⚡" : "⚠️";
}

function signalEmoji(s) {
  return s === "LONG" ? "🟢" : s === "SHORT" ? "🔴" : "⏸";
}

function trendEmoji(t) {
  if (!t) return "➖";
  if (t.includes("BULLISH")) return "📈";
  if (t.includes("BEARISH")) return "📉";
  return "➖";
}

/**
 * Format pesan sinyal LONG/SHORT lengkap
 */
function formatSignalMessage(r, timeframe, sessionLabel) {
  const ce    = confidenceEmoji(r.confidence);
  const se    = signalEmoji(r.signal);
  const tf    = timeframe || config.TIMEFRAME;

  const condBar   = `${"█".repeat(r.conditionsMet)}${"░".repeat(r.conditionsTotal - r.conditionsMet)}`;
  const metLabel  = `${r.conditionsMet}/${r.conditionsTotal}`;

  const reasonText = r.reasons && r.reasons.length > 0
    ? r.reasons.slice(0, 6).map(x => `  • ${x}`).join("\n")
    : "  • Semua kondisi terpenuhi";

  return (
`${se}${se} *XAUUSD ${r.signal} SIGNAL* ${se}${se}
🕐 TF: \`${tf}\`  |  📍 Sesi: _${sessionLabel || "–"}_
📅 \`${r.time}\`

━━━━━━━━━━━━━━━━━━━━━━━━
💰 *Entry:*    \`${r.entryPrice}\`
🛑 *Stop Loss:* \`${r.stopLoss}\`  _(Risk: ${r.risk} pts)_

🎯 *TP1:* \`${r.tp1}\`  _(RR 1:1)_
🎯 *TP2:* \`${r.tp2}\`  _(RR 1:2)_
🎯 *TP3:* \`${r.tp3}\`  _(RR 1:3)_

━━━━━━━━━━━━━━━━━━━━━━━━
📊 *Indicators*
RSI (14):      \`${r.rsi}\`
StochRSI K/D:  \`${r.stochK} / ${r.stochD}\`
EMA 9/21/50:   \`${r.ema9} / ${r.ema21} / ${r.ema50}\`
VWAP:          \`${r.vwap}\`
MACD Hist:     \`${r.macdHist}\`
BB Upper/Lower: \`${r.bbUpper} / ${r.bbLower}\`
ADX:           \`${r.adx}\` (+DI: ${r.plusDI} / -DI: ${r.minusDI})
Volume:        \`${r.volume?.ratio}x avg\` ${r.volume?.isSpike ? "🔔 SPIKE!" : ""}
ATR:           \`${r.atr}\`

━━━━━━━━━━━━━━━━━━━━━━━━
🌐 *Multi-Timeframe*
HTF (1H):  \`${r.htfTrend}\` ${trendEmoji(r.htfTrend)}
MTF (15M): \`${r.mtfTrend}\` ${trendEmoji(r.mtfTrend)}
Pattern:   \`${r.pattern?.pattern || "None"}\` ${r.pattern?.bias === "bullish" ? "📈" : r.pattern?.bias === "bearish" ? "📉" : ""}

━━━━━━━━━━━━━━━━━━━━━━━━
📐 *Key Levels*
Support:    \`${r.roundSupport}\`
Resistance: \`${r.roundResistance}\`
Swing Low:  \`${r.swingLow}\`
Swing High: \`${r.swingHigh}\`

━━━━━━━━━━━━━━━━━━━━━━━━
${ce} *Confidence: ${r.confidence}*
Kondisi: \`${condBar}\` ${metLabel}

📝 *Alasan:*
${reasonText}

━━━━━━━━━━━━━━━━━━━━━━━━
⚠️ _Pasang SL. Max risiko 1–2% per trade._
_HV: ${r.historicalVol}%  |  ATR: ${r.atr}_`
  );
}

/**
 * Format pesan NO TRADE
 */
function formatNoTradeMessage(r, timeframe, sessionLabel) {
  return (
`⏸ *XAUUSD — NO TRADE SETUP*
🕐 TF: \`${timeframe || config.TIMEFRAME}\`  |  📍 Sesi: _${sessionLabel || "–"}_
📅 \`${new Date().toISOString()}\`

📊 *Snapshot Indikator*
RSI:    \`${r.rsi || "–"}\`
EMA 9:  \`${r.ema9 || "–"}\`  |  EMA 21: \`${r.ema21 || "–"}\`
ADX:    \`${r.adx || "–"}\`
VWAP:   \`${r.vwap || "–"}\`

📝 _${r.reason}_`
  );
}

/**
 * Format pesan sesi tidak valid / news blackout / risk halt
 */
function formatBlockedMessage(type, reason) {
  const icons = { session: "🌙", news: "📰", risk: "🛡️" };
  return `${icons[type] || "⛔"} *Trading Diblokir*\n\n_${reason}_`;
}

/**
 * Format pesan QUICK SCAN — Analisa Cepat SMC + RSI
 */
function formatQuickScanMessage(result, timeframe) {
  const tf = timeframe || config.TIMEFRAME;
  const timestamp = new Date().toISOString();
  
  // Tentukan signal emoji dan arah
  let signalText = "⏸ NEUTRAL";
  let signalEmoji = "⏸";
  
  if (result.smcSignal === "BUY_AT_ZONE") {
    signalText = "🟢 BUY ZONE";
    signalEmoji = "🟢";
  } else if (result.smcSignal === "SELL_AT_ZONE") {
    signalText = "🔴 SELL ZONE";
    signalEmoji = "🔴";
  }
  
  // RSI confluence
  let rsiConfluence = "❌ No confirmation";
  if (result.rsi !== null) {
    if (result.smcSignal === "BUY_AT_ZONE" && result.rsi < 50) {
      rsiConfluence = "✅ RSI Bullish Confluence";
    } else if (result.smcSignal === "SELL_AT_ZONE" && result.rsi > 50) {
      rsiConfluence = "✅ RSI Bearish Confluence";
    } else if (result.rsi < 30) {
      rsiConfluence = "⚠️ RSI Oversold";
    } else if (result.rsi > 70) {
      rsiConfluence = "⚠️ RSI Overbought";
    }
  }
  
  // Build message
  let msg = `${signalEmoji}${signalEmoji} *XAUUSD QUICK SCAN ${signalText}*${signalEmoji}${signalEmoji}
🕐 TF: \`${tf}\`
📅 \`${timestamp}\`

━━━━━━━━━━━━━━━━━━━━━━━━
📍 *SMC Analysis*
Signal: \`${result.smcSignal}\`
Confidence: \`${result.smcConfidence}%\`
Zones: \`${result.totalZones} zone(s)\``;

  // Add FVG info jika ada
  if (result.fvgs && result.fvgs.length > 0) {
    const fvgList = result.fvgs.slice(0, 3).map((f, i) => 
      `  ${i+1}. ${f.type} — Gap: \`${f.gapSize}\` pts`
    ).join("\n");
    msg += `\n\n📊 *Fair Value Gaps*\n${fvgList}`;
  }
  
  // Add OB info jika ada
  if (result.ob) {
    msg += `\n\n🔐 *Order Block*\nType: \`${result.ob.type}\`\nPrice Range: \`${result.ob.bottomPrice} - ${result.ob.topPrice}\``;
  }
  
  msg += `\n\n━━━━━━━━━━━━━━━━━━━━━━━━
📈 *RSI Analysis (Period ${result.rsiPeriod})*
RSI Value: \`${result.rsi}\`
${rsiConfluence}
Stochastic RSI K: \`${result.stochK}\`
Stochastic RSI D: \`${result.stochD}\`

━━━━━━━━━━━━━━━━━━━━━━━━
📐 *Price Levels*
Current Price: \`${result.currentPrice}\``;

  if (result.swingLow !== null) msg += `\nSwing Low: \`${result.swingLow}\``;
  if (result.swingHigh !== null) msg += `\nSwing High: \`${result.swingHigh}\``;

  msg += `\n\n━━━━━━━━━━━━━━━━━━━━━━━━
💡 *Summary*\nSMC: \`${result.smcSignal}\`
RSI: \`${result.rsiStatus}\`
Overall: \`${result.overallSignal}\`

_Use this scan for quick confluence checks before entering trades._`;

  return msg;
}

// ──────────────────────────────────────────────────────────────
//  KIRIM PESAN
// ──────────────────────────────────────────────────────────────

async function sendMessage(chatId, text, parseMode = "Markdown") {
  try {
    const res  = await fetch(`${TG_API}/sendMessage`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id:                  chatId,
        text,
        parse_mode:               parseMode,
        disable_web_page_preview: true,
      }),
    });
    const json = await res.json();
    if (!json.ok) console.error(`[Telegram] Gagal ke ${chatId}: ${json.description}`);
  } catch (err) {
    console.error("[Telegram] Error:", err.message);
  }
}

/**
 * Broadcast sinyal ke semua subscriber
 */
async function broadcastSignal(result, timeframe, sessionLabel, blockInfo = null) {
  let message;

  if (blockInfo) {
    message = formatBlockedMessage(blockInfo.type, blockInfo.reason);
  } else if (result.signal === "LONG" || result.signal === "SHORT") {
    message = formatSignalMessage(result, timeframe, sessionLabel);
  } else {
    // Opsional: uncomment untuk kirim NO_TRADE notification
    // message = formatNoTradeMessage(result, timeframe, sessionLabel);
    console.log("[Bot] NO_TRADE — tidak dikirim ke Telegram.");
    return;
  }

  for (const chatId of subscribedChats) {
    await sendMessage(chatId, message);
    await sleep(300); // Rate limit
  }
}

/**
 * Kirim status ke satu chat (untuk /scan dan /status)
 */
async function sendStatus(chatId, result, timeframe, sessionLabel) {
  const msg = result.signal && result.signal !== "NO_TRADE"
    ? formatSignalMessage(result, timeframe, sessionLabel)
    : formatNoTradeMessage(result, timeframe, sessionLabel);
  await sendMessage(chatId, msg);
}

/**
 * Kirim daily report ke semua subscriber
 */
async function broadcastDailyReport() {
  const report = formatDailyReport();
  for (const chatId of subscribedChats) {
    await sendMessage(chatId, report);
    await sleep(300);
  }
  console.log("[Bot] Daily report terkirim.");
}

/**
 * Kirim quick scan hasil ke satu chat
 */
async function sendQuickScan(chatId, result, timeframe) {
  const msg = formatQuickScanMessage(result, timeframe);
  await sendMessage(chatId, msg);
}

// ──────────────────────────────────────────────────────────────
//  POLLING & COMMANDS
// ──────────────────────────────────────────────────────────────

async function getUpdates() {
  try {
    const res  = await fetch(`${TG_API}/getUpdates?offset=${lastUpdateOffset + 1}&timeout=20`);
    const json = await res.json();
    if (json.ok && json.result.length > 0) return json.result;
  } catch (err) {
    console.error("[Polling] Error:", err.message);
  }
  return [];
}

async function processUpdates(onCommand) {
  const updates = await getUpdates();

  for (const update of updates) {
    lastUpdateOffset = update.update_id;
    const msg = update.message;
    if (!msg?.text) continue;

    const chatId = String(msg.chat.id);
    const text   = msg.text.trim().split(" ")[0].toLowerCase();

    // Auto-subscribe
    if (!subscribedChats.has(chatId)) {
      subscribedChats.add(chatId);
      console.log(`[Bot] Chat subscribe: ${chatId}`);
    }

    switch (text) {
      case "/start":
        await sendMessage(chatId,
          `👋 *Selamat datang di XAUUSD Signal Bot v2.0!*\n\n` +
          `🔬 _Sistem multi-konfirmasi dengan 14 kondisi per sinyal_\n\n` +
          `*📋 Commands:*\n` +
          `/scan — Scan sinyal sekarang\n` +
          `/quickscan — Scan cepat (SMC + RSI)\n` +
          `/status — Status indikator terkini\n` +
          `/stats — Statistik performa hari ini\n` +
          `/backtest — Jalankan backtest\n` +
          `/sessions — Jadwal sesi trading\n` +
          `/help — Panduan lengkap\n` +
          `/stop — Berhenti berlangganan`
        );
        break;

      case "/stop":
        subscribedChats.delete(chatId);
        await sendMessage(chatId, "⏹ Kamu telah berhenti berlangganan.");
        break;

      case "/help":
        await sendMessage(chatId,
          `📖 *Panduan XAUUSD Signal Bot v2.0*\n\n` +
          `*Indikator yang digunakan:*\n` +
          `• RSI (14) + Stochastic RSI\n` +
          `• EMA 9 / EMA 21 / EMA 50\n` +
          `• MACD (12/26/9)\n` +
          `• Bollinger Bands (20,2)\n` +
          `• VWAP (daily reset)\n` +
          `• ADX (14) — filter trend\n` +
          `• Volume analysis\n` +
          `• Candlestick patterns\n\n` +
          `*Filter tambahan:*\n` +
          `• Multi-Timeframe (5M + 15M + 1H)\n` +
          `• Session filter (London/NY)\n` +
          `• News blackout filter\n` +
          `• Daily loss limit protection\n\n` +
          `*Sinyal dikirim hanya jika ≥8/14 kondisi terpenuhi.*\n` +
          `*Minimum confidence: Medium.*`
        );
        break;

      case "/sessions":
        const schedule = getSessionSchedule();
        const schedText = schedule.map(s =>
          `${s.trading} *${s.session}*\n   UTC: ${s.utc} | WIB: ${s.wib} (${s.quality})`
        ).join("\n\n");
        await sendMessage(chatId, `🕐 *Jadwal Sesi Trading XAUUSD*\n\n${schedText}`);
        break;

      case "/stats":
        const stats = getStats();
        await sendMessage(chatId,
          `📊 *Session Statistics*\n\n` +
          `Sinyal: \`${stats.totalSignals}\` (LONG: ${stats.longSignals}, SHORT: ${stats.shortSignals})\n` +
          `WIN: \`${stats.wins}\` | LOSS: \`${stats.losses}\` | BE: \`${stats.breakevens}\`\n` +
          `Winrate: \`${stats.winrate}%\`\n` +
          `Net P&L: \`${stats.netPnLR}R\`\n` +
          `Profit Factor: \`${stats.profitFactor}\`\n` +
          `Expectancy: \`${stats.expectancy}R/trade\``
        );
        break;

      case "/scan":
      case "/status":
      case "/quickscan":
      case "/backtest":
        if (typeof onCommand === "function") {
          onCommand({
            command: text.replace("/", ""),
            chatId,
          });
        }
        break;

      default:
        if (text.startsWith("/")) {
          await sendMessage(chatId, `❓ Command tidak dikenal. Ketik /help untuk panduan.`);
        }
    }
  }
}

// ──────────────────────────────────────────────────────────────
//  HELPERS
// ──────────────────────────────────────────────────────────────

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = {
  sendMessage,
  broadcastSignal,
  broadcastDailyReport,
  sendStatus,
  sendQuickScan,
  processUpdates,
  subscribedChats,
  formatSignalMessage,
  formatNoTradeMessage,
  formatQuickScanMessage,
};
