// ================================================================
// logger.js — Logging sinyal, tracking performa, daily report
// ================================================================

const fs   = require("fs");
const path = require("path");

const LOG_DIR  = path.join(__dirname, "logs");
const LOG_FILE = () => path.join(LOG_DIR, `trades_${new Date().toISOString().split("T")[0]}.json`);

// Buat folder logs jika belum ada
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });

// ── In-memory trade log ────────────────────────────────────────
let tradeLog = [];
let sessionStats = {
  totalSignals:      0,
  longSignals:       0,
  shortSignals:      0,
  noTradeSignals:    0,
  wins:              0,
  losses:            0,
  breakevens:        0,
  totalPnLR:         0,       // Total profit dalam satuan R
  maxWinStreak:      0,
  maxLossStreak:     0,
  currentStreak:     0,
  streakType:        null,    // "win" | "loss"
  startTime:         new Date().toISOString(),
};

// ──────────────────────────────────────────────────────────────
//  LOG SINYAL (saat signal dikirim)
// ──────────────────────────────────────────────────────────────

/**
 * Catat sinyal yang baru dikirim
 */
function logSignal(result) {
  const entry = {
    id:         `trade_${Date.now()}`,
    timestamp:  new Date().toISOString(),
    signal:     result.signal,
    entryPrice: result.entryPrice,
    stopLoss:   result.stopLoss,
    tp1:        result.tp1,
    tp2:        result.tp2,
    tp3:        result.tp3,
    confidence: result.confidence,
    rsi:        result.rsi,
    adx:        result.adx,
    htfTrend:   result.htfTrend,
    mtfTrend:   result.mtfTrend,
    pattern:    result.pattern?.pattern || null,
    outcome:    null,    // Diisi nanti: WIN | LOSS | BREAKEVEN
    pnlR:       null,    // Profit/loss dalam R
    session:    result.session || "UNKNOWN",
  };

  tradeLog.push(entry);
  sessionStats.totalSignals++;

  if (result.signal === "LONG")      sessionStats.longSignals++;
  else if (result.signal === "SHORT") sessionStats.shortSignals++;
  else                                sessionStats.noTradeSignals++;

  saveToFile();
  return entry.id;
}

/**
 * Update outcome trade berdasarkan ID
 */
function updateTradeOutcome(tradeId, outcome, pnlR = 0) {
  const trade = tradeLog.find(t => t.id === tradeId);
  if (!trade) return;

  trade.outcome  = outcome;
  trade.pnlR     = pnlR;
  trade.closedAt = new Date().toISOString();

  if (outcome === "WIN") {
    sessionStats.wins++;
    sessionStats.totalPnLR += pnlR;
    if (sessionStats.streakType === "win") {
      sessionStats.currentStreak++;
    } else {
      sessionStats.currentStreak  = 1;
      sessionStats.streakType     = "win";
    }
    sessionStats.maxWinStreak = Math.max(sessionStats.maxWinStreak, sessionStats.currentStreak);

  } else if (outcome === "LOSS") {
    sessionStats.losses++;
    sessionStats.totalPnLR -= Math.abs(pnlR);
    if (sessionStats.streakType === "loss") {
      sessionStats.currentStreak++;
    } else {
      sessionStats.currentStreak  = 1;
      sessionStats.streakType     = "loss";
    }
    sessionStats.maxLossStreak = Math.max(sessionStats.maxLossStreak, sessionStats.currentStreak);

  } else {
    sessionStats.breakevens++;
    sessionStats.currentStreak = 0;
    sessionStats.streakType    = null;
  }

  saveToFile();
}

// ──────────────────────────────────────────────────────────────
//  STATISTIK
// ──────────────────────────────────────────────────────────────

function getStats() {
  const closed  = tradeLog.filter(t => t.outcome !== null);
  const wins    = closed.filter(t => t.outcome === "WIN");
  const losses  = closed.filter(t => t.outcome === "LOSS");
  const total   = wins.length + losses.length;
  const winrate = total === 0 ? 0 : (wins.length / total * 100);
  const avgWin  = wins.length > 0   ? wins.reduce((s, t) => s + t.pnlR, 0) / wins.length : 0;
  const avgLoss = losses.length > 0 ? Math.abs(losses.reduce((s, t) => s + t.pnlR, 0) / losses.length) : 0;
  const pf      = avgLoss === 0 ? Infinity : (avgWin * wins.length) / (avgLoss * losses.length);

  return {
    ...sessionStats,
    totalClosed:   closed.length,
    winrate:       parseFloat(winrate.toFixed(1)),
    avgWinR:       parseFloat(avgWin.toFixed(2)),
    avgLossR:      parseFloat(Math.abs(avgLoss).toFixed(2)),
    profitFactor:  isFinite(pf) ? parseFloat(pf.toFixed(2)) : "∞",
    netPnLR:       parseFloat(sessionStats.totalPnLR.toFixed(2)),
    expectancy:    total === 0 ? 0 : parseFloat(((winrate / 100) * avgWin - (1 - winrate / 100) * Math.abs(avgLoss)).toFixed(3)),
  };
}

// ──────────────────────────────────────────────────────────────
//  FORMAT LAPORAN HARIAN TELEGRAM
// ──────────────────────────────────────────────────────────────

function formatDailyReport() {
  const s   = getStats();
  const now = new Date();

  const winEmoji  = s.winrate >= 65 ? "🔥" : s.winrate >= 55 ? "✅" : "⚠️";
  const pnlEmoji  = s.netPnLR > 0 ? "📈" : s.netPnLR < 0 ? "📉" : "➖";
  const pfLabel   = typeof s.profitFactor === "number"
    ? (s.profitFactor >= 2 ? "Excellent" : s.profitFactor >= 1.5 ? "Good" : "Poor")
    : "∞";

  return (
`📊 *DAILY PERFORMANCE REPORT*
📅 ${now.toISOString().split("T")[0]} | XAUUSD

━━━━━━━━━━━━━━━━━━━━━
📡 *Signal Summary*
Total Sinyal:  \`${s.totalSignals}\`
├── LONG:      \`${s.longSignals}\`
├── SHORT:     \`${s.shortSignals}\`
└── NO TRADE:  \`${s.noTradeSignals}\`

━━━━━━━━━━━━━━━━━━━━━
${winEmoji} *Trade Results*
WIN:       \`${s.wins}\`  |  LOSS: \`${s.losses}\`  |  BE: \`${s.breakevens}\`
Winrate:   \`${s.winrate}%\`
Net P&L:   \`${s.netPnLR > 0 ? "+" : ""}${s.netPnLR}R\` ${pnlEmoji}

━━━━━━━━━━━━━━━━━━━━━
📐 *Performance Metrics*
Avg Win:       \`+${s.avgWinR}R\`
Avg Loss:      \`-${s.avgLossR}R\`
Profit Factor: \`${s.profitFactor}\` (${pfLabel})
Expectancy:    \`${s.expectancy}R/trade\`

Max Win Streak:  \`${s.maxWinStreak}\`
Max Loss Streak: \`${s.maxLossStreak}\`

━━━━━━━━━━━━━━━━━━━━━
_Bot running since ${new Date(s.startTime).toLocaleTimeString("id-ID")} WIB_`
  );
}

// ──────────────────────────────────────────────────────────────
//  PERSIST KE FILE
// ──────────────────────────────────────────────────────────────

function saveToFile() {
  try {
    const data = { stats: sessionStats, trades: tradeLog };
    fs.writeFileSync(LOG_FILE(), JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("[Logger] Gagal simpan log:", err.message);
  }
}

function loadFromFile() {
  try {
    const file = LOG_FILE();
    if (fs.existsSync(file)) {
      const data     = JSON.parse(fs.readFileSync(file, "utf8"));
      tradeLog       = data.trades     || [];
      sessionStats   = { ...sessionStats, ...(data.stats || {}) };
      console.log(`[Logger] Log dimuat: ${tradeLog.length} trades hari ini.`);
    }
  } catch (err) {
    console.warn("[Logger] Gagal load log sebelumnya:", err.message);
  }
}

// Load log saat modul diinisialisasi
loadFromFile();

module.exports = {
  logSignal,
  updateTradeOutcome,
  getStats,
  formatDailyReport,
};
